import type { Db } from "@/lib/db/types";
import type { Job } from "@/lib/types";
import type { FreeJobAdapter, JobCandidate } from "@/lib/freeJobs/types";
import { listEmployers, type Employer } from "@/lib/settings/repo";
import { effectiveMaxAgeDays, isRecentFor, matchesLocation, matchesTitle, needsSetup, normalizeSearchRules, type SearchRules } from "@/lib/settings/searchRules";
import { crawlTarget, type CrawlOutcome } from "./crawler";
import { linkedinTargetsFor, sourceFor, targetsFor, type CrawlTarget, type TargetConfig } from "./targets";

export const REFRESH_COOLDOWN_MS = 5 * 60_000;
export const CRAWL_CONCURRENCY = 8;

type Followed = { target: CrawlTarget; employer: Employer | null };

function followed(employers: Employer[], rules: SearchRules): Followed[] {
  const byKey = new Map<string, Followed>();
  for (const employer of employers) {
    if (!employer.enabled) continue;
    for (const target of targetsFor(employer, rules)) if (!byKey.has(target.key)) byKey.set(target.key, { target, employer });
  }
  return [...byKey.values()];
}

/** Job ids are `<targetKey>_<externalId>`; the key is hex, so the first underscore splits them. */
export const jobId = (key: string, externalId: string) => `${key}_${externalId}`;
export function parseJobId(id: string): { key: string; externalId: string } | null {
  const i = id.indexOf("_");
  return i > 0 && /^[0-9a-f]+$/.test(id.slice(0, i)) ? { key: id.slice(0, i), externalId: id.slice(i + 1) } : null;
}

type PostingRow = {
  company?: string | null;
  target_key: string; external_id: string; title: string; location: string; location_unknown: boolean;
  apply_link: string | null; posted_at: string | null; first_seen_at: string; has_description: boolean;
};

/** Place words hidden in a posting's link (sitemap sources list no location): "Abu-Dhabi-Senior-Manager". */
const linkText = (link: string | null) => decodeURIComponent((link ?? "").split("/").pop() ?? "").replace(/[-_]+/g, " ");

export type UserJobs = { jobs: Job[]; followedCount: number; crawledCount: number; lastCrawledAt: number | null; failed: string[] };

/** The user's jobs: the shared postings of the career sites they follow, filtered by their own rules. */
export async function loadUserJobs(
  db: Db, userId: string, rules: SearchRules, opts: { linkedin?: boolean; now?: number } = {},
): Promise<UserJobs> {
  const now = opts.now ?? Date.now();
  if (needsSetup(rules)) return { jobs: [], followedCount: 0, crawledCount: 0, lastCrawledAt: null, failed: [] };
  const employers = await listEmployers(db, userId);
  const list: Followed[] = followed(employers, rules);
  if (opts.linkedin) for (const target of linkedinTargetsFor(rules)) list.push({ target, employer: null });
  if (!list.length) return { jobs: [], followedCount: 0, crawledCount: 0, lastCrawledAt: null, failed: [] };
  const keys = list.map((f) => f.target.key);
  const cutoff = new Date(now - effectiveMaxAgeDays(rules) * 86_400_000).toISOString();
  const [rows, state] = await Promise.all([
    db.query<PostingRow>(
      `SELECT target_key, external_id, title, location, location_unknown, apply_link, posted_at, first_seen_at,
              company, (description IS NOT NULL) AS has_description
         FROM postings WHERE target_key = ANY($1::text[]) AND (posted_at IS NULL OR posted_at >= $2::timestamptz)`,
      [keys, cutoff],
    ),
    db.query<{ key: string; last_finished_at: string | null; last_ok: boolean | null }>(
      "SELECT key, last_finished_at, last_ok FROM crawl_targets WHERE key = ANY($1::text[])",
      [keys],
    ),
  ]);
  const employerOf = new Map(list.map((f) => [f.target.key, f.employer?.name ?? "LinkedIn"]));
  const isLinkedIn = new Set(list.filter((f) => f.employer === null).map((f) => f.target.key));
  const jobs: Job[] = [];
  for (const r of rows) {
    const where = r.location_unknown ? `${r.title} ${linkText(r.apply_link)}` : r.location;
    if (!matchesLocation(where, rules) || !matchesTitle(r.title, rules)) continue;
    const board = isLinkedIn.has(r.target_key);
    const company = (board ? r.company : null) || (employerOf.get(r.target_key) ?? "");
    jobs.push({
      id: jobId(r.target_key, r.external_id),
      title: r.title,
      company,
      location: r.location,
      salary: null,
      description: "",
      applyLink: r.apply_link,
      source: board ? "LinkedIn" : `${company} careers site`,
      postedAt: r.posted_at ? new Date(r.posted_at).toISOString() : null,
      directEmployer: !board,
      firstSeenAt: new Date(r.first_seen_at).getTime(),
    });
  }
  jobs.sort((a, b) => Date.parse(b.postedAt ?? "") - Date.parse(a.postedAt ?? "") || (b.firstSeenAt ?? 0) - (a.firstSeenAt ?? 0));
  // The same posting can come from two searches (e.g. two titles); show it once.
  const seenLinks = new Set<string>();
  const unique = jobs.filter((j) => {
    if (!j.applyLink) return true;
    if (seenLinks.has(j.applyLink)) return false;
    seenLinks.add(j.applyLink);
    return true;
  });
  const times = state.map((s) => (s.last_finished_at ? new Date(s.last_finished_at).getTime() : 0)).filter(Boolean);
  const failed = state.filter((s) => s.last_ok === false).map((s) => employerOf.get(s.key) ?? s.key);
  return {
    jobs: unique,
    followedCount: list.length,
    crawledCount: state.filter((s) => s.last_finished_at).length,
    lastCrawledAt: times.length ? Math.max(...times) : null,
    failed,
  };
}

async function inPool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) await fn(items[next++]);
    }),
  );
}

/** Crawls the given targets that have not been read within the cooldown. */
export async function crawlStale(
  db: Db,
  candidates: CrawlTarget[],
  adapters: Record<string, FreeJobAdapter>,
  opts: { cooldownMs?: number; signal: AbortSignal; limit?: number; now?: Date },
): Promise<{ outcomes: CrawlOutcome[]; skipped: number }> {
  const now = opts.now ?? new Date();
  const cooldown = opts.cooldownMs ?? REFRESH_COOLDOWN_MS;
  if (!candidates.length) return { outcomes: [], skipped: 0 };
  const state = await db.query<{ key: string; last_started_at: string | null }>(
    "SELECT key, last_started_at FROM crawl_targets WHERE key = ANY($1::text[])",
    [candidates.map((c) => c.key)],
  );
  const startedAt = new Map(state.map((s) => [s.key, s.last_started_at ? new Date(s.last_started_at).getTime() : 0]));
  const due = candidates
    .filter((c) => now.getTime() - (startedAt.get(c.key) ?? 0) >= cooldown)
    .sort((a, b) => (startedAt.get(a.key) ?? 0) - (startedAt.get(b.key) ?? 0))
    .slice(0, opts.limit ?? candidates.length);
  const outcomes: CrawlOutcome[] = [];
  await inPool(due, CRAWL_CONCURRENCY, async (t) => {
    outcomes.push(await crawlTarget(db, t, adapters, opts.signal, now));
  });
  return { outcomes, skipped: candidates.length - due.length };
}

/** Refresh for one signed-in user: only their own followed targets, each at most once per cooldown. */
export async function refreshForUser(
  db: Db, userId: string, rules: SearchRules, adapters: Record<string, FreeJobAdapter>, signal: AbortSignal,
  cooldownMs = REFRESH_COOLDOWN_MS,
) {
  // Only career sites are read during a request. LinkedIn is read by the scheduled crawler,
  // because LinkedIn blocks servers that ask too often.
  const list = followed(await listEmployers(db, userId), rules);
  return crawlStale(db, list.map((f) => f.target), adapters, { signal, cooldownMs });
}

/** Scheduled run: every target any user follows, oldest first, bounded so it fits one request. */
export async function crawlAllDue(
  db: Db, adapters: Record<string, FreeJobAdapter>, signal: AbortSignal, opts: { cooldownMs: number; limit: number },
) {
  const rows = await db.query<{ platform: string; config: Record<string, unknown>; enabled: boolean; search_rules: Record<string, unknown> }>(
    `SELECT e.platform, e.config, e.enabled, s.search_rules
       FROM user_employers e LEFT JOIN user_settings s ON s.user_id = e.user_id WHERE e.enabled`,
  );
  const all = new Map<string, CrawlTarget>();
  for (const r of rows) {
    for (const t of targetsFor({ platform: r.platform, config: r.config }, normalizeSearchRules(r.search_rules))) all.set(t.key, t);
  }
  return crawlStale(db, [...all.values()], adapters, { signal, cooldownMs: opts.cooldownMs, limit: opts.limit });
}

/** Scheduled LinkedIn run: the searches wanted by every user who turned LinkedIn on, oldest first. */
export async function crawlLinkedInDue(
  db: Db, adapters: Record<string, FreeJobAdapter>, signal: AbortSignal, opts: { cooldownMs: number; limit: number },
) {
  const rows = await db.query<{ search_rules: Record<string, unknown> }>(
    "SELECT search_rules FROM user_settings WHERE linkedin_enabled",
  );
  const all = new Map<string, CrawlTarget>();
  for (const r of rows) {
    const rules = normalizeSearchRules(r.search_rules);
    if (needsSetup(rules)) continue;
    for (const t of linkedinTargetsFor(rules)) all.set(t.key, t);
  }
  return crawlStale(db, [...all.values()], adapters, { signal, cooldownMs: opts.cooldownMs, limit: opts.limit });
}

/** A job's full text: cached when the list gave it, otherwise read from the site once when first opened. */
export async function getJobDescription(
  db: Db, id: string, adapters: Record<string, FreeJobAdapter>, signal: AbortSignal,
): Promise<string | null> {
  const parsed = parseJobId(id);
  if (!parsed) return null;
  const [row] = await db.query<PostingRow & { description: string | null; adapter: string; config: TargetConfig }>(
    `SELECT p.*, t.adapter, t.config FROM postings p JOIN crawl_targets t ON t.key = p.target_key
      WHERE p.target_key = $1 AND p.external_id = $2`,
    [parsed.key, parsed.externalId],
  );
  if (!row) return null;
  if (row.description) return row.description;
  const adapter = adapters[row.adapter];
  if (!adapter?.hydrate) return null;
  const candidate: JobCandidate = {
    externalId: row.external_id, title: row.title, location: row.location,
    applyLink: row.apply_link ?? "", postedAt: row.posted_at ? new Date(row.posted_at).toISOString() : null,
  };
  const detail = await adapter.hydrate(sourceFor({ key: row.target_key, adapter: row.adapter, config: row.config }, row.target_key), candidate, signal);
  await db.query(
    `UPDATE postings SET description = $3,
            title = COALESCE(NULLIF($4, ''), title),
            location = COALESCE(NULLIF($5, ''), location),
            location_unknown = false
      WHERE target_key = $1 AND external_id = $2`,
    [parsed.key, parsed.externalId, detail.description.slice(0, 20_000), detail.title ?? "", detail.location ?? ""],
  );
  return detail.description;
}

export { followed as followedTargets, isRecentFor };
