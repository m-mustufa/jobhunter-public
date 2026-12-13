import type { Db } from "@/lib/db/types";
import type { FreeJobAdapter } from "@/lib/freeJobs/types";
import { sourceFor, type CrawlTarget } from "./targets";

export const MISSES_BEFORE_CLOSED = 2;
const MAX_AGE_DAYS = 120; // postings older than this are never useful
const MAX_DESCRIPTION_CHARS = 20_000;

export type CrawlOutcome = { key: string; ok: boolean; count: number; incomplete: boolean; error?: string };

/**
 * Reads one career site and records everything it lists (no per-user filtering here, so the result
 * can serve every user). Postings it stops listing are removed only after MISSES_BEFORE_CLOSED complete
 * crawls in a row, and never when the crawl was cut short or the site suddenly listed nothing.
 */
export async function crawlTarget(
  db: Db,
  target: CrawlTarget,
  adapters: Record<string, FreeJobAdapter>,
  signal: AbortSignal,
  now = new Date(),
): Promise<CrawlOutcome> {
  await db.query(
    `INSERT INTO crawl_targets (key, adapter, config, last_started_at) VALUES ($1, $2, $3, $4)
     ON CONFLICT (key) DO UPDATE SET last_started_at = EXCLUDED.last_started_at`,
    [target.key, target.adapter, JSON.stringify(target.config), now.toISOString()],
  );
  try {
    const adapter = adapters[target.adapter];
    if (!adapter) throw new Error(`No adapter for ${target.adapter}`);
    const list = await adapter.list(sourceFor(target, target.key), signal);
    const incomplete = list.incomplete === true;

    if (list.length === 0) {
      const [{ n }] = await db.query<{ n: string }>("SELECT count(*) AS n FROM postings WHERE target_key = $1", [target.key]);
      if (Number(n) > 0) throw new Error("the site listed no postings; keeping the saved ones");
    }
    if (list.length) {
      const seenAt = now.toISOString();
      await db.query(
        `INSERT INTO postings (target_key, external_id, title, location, location_unknown, apply_link, posted_at, description, company, first_seen_at, last_seen_at, missed)
         SELECT $1, t.ext, t.title, t.loc, t.unk, t.link, t.posted::timestamptz, t.descr, t.comp, $2::timestamptz, $2::timestamptz, 0
           FROM unnest($3::text[], $4::text[], $5::text[], $6::boolean[], $7::text[], $8::text[], $9::text[], $10::text[])
                AS t(ext, title, loc, unk, link, posted, descr, comp)
         ON CONFLICT (target_key, external_id) DO UPDATE SET
           title = EXCLUDED.title,
           location = CASE WHEN EXCLUDED.location_unknown THEN postings.location ELSE EXCLUDED.location END,
           location_unknown = EXCLUDED.location_unknown AND postings.location_unknown,
           apply_link = EXCLUDED.apply_link,
           posted_at = COALESCE(EXCLUDED.posted_at, postings.posted_at),
           description = COALESCE(EXCLUDED.description, postings.description),
           company = COALESCE(EXCLUDED.company, postings.company),
           last_seen_at = EXCLUDED.last_seen_at,
           missed = 0`,
        [
          target.key,
          seenAt,
          list.map((c) => c.externalId),
          list.map((c) => c.title.trim()),
          list.map((c) => c.location.trim()),
          list.map((c) => c.locationUnknown === true),
          list.map((c) => c.applyLink || null),
          list.map((c) => c.postedAt || null),
          list.map((c) => (c.description ? c.description.slice(0, MAX_DESCRIPTION_CHARS) : null)),
          list.map((c) => c.company?.trim() || null),
        ],
      );
      if (!incomplete) {
        // Not listed this time: count a miss, and drop the ones missed enough times.
        // One statement: rows that reach the limit are deleted, the rest get one more miss.
        // (A row can't be both updated and deleted in one statement, hence the missed + 1 test.)
        await db.query(
          `WITH gone AS (
             DELETE FROM postings WHERE target_key = $1 AND last_seen_at < $2::timestamptz AND missed + 1 >= $3 RETURNING 1
           )
           UPDATE postings SET missed = missed + 1
            WHERE target_key = $1 AND last_seen_at < $2::timestamptz AND missed + 1 < $3`,
          [target.key, seenAt, MISSES_BEFORE_CLOSED],
        );
      }
      await db.query("DELETE FROM postings WHERE target_key = $1 AND posted_at < $2::timestamptz", [
        target.key,
        new Date(now.getTime() - MAX_AGE_DAYS * 86_400_000).toISOString(),
      ]);
    }
    await db.query(
      `UPDATE crawl_targets SET last_finished_at = $2, last_ok = true, last_error = NULL, last_count = $3, incomplete = $4 WHERE key = $1`,
      [target.key, new Date().toISOString(), list.length, incomplete],
    );
    return { key: target.key, ok: true, count: list.length, incomplete };
  } catch (error) {
    const message = error instanceof Error ? error.message : "crawl failed";
    await db.query(`UPDATE crawl_targets SET last_finished_at = $2, last_ok = false, last_error = $3 WHERE key = $1`, [
      target.key,
      new Date().toISOString(),
      message.slice(0, 300),
    ]);
    return { key: target.key, ok: false, count: 0, incomplete: false, error: message };
  }
}
