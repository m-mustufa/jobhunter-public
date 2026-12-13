import { randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { migrate } from "@/lib/db/migrate";
import type { Db } from "@/lib/db/types";
import { crawlTarget } from "@/lib/crawl/crawler";
import { crawlStale, getJobDescription, loadUserJobs, parseJobId, refreshForUser } from "@/lib/crawl/service";
import { targetKey, targetsFor } from "@/lib/crawl/targets";
import type { CandidateList, FreeJobAdapter, JobCandidate } from "@/lib/freeJobs/types";
import { addEmployer, saveSettings } from "@/lib/settings/repo";
import { normalizeSearchRules } from "@/lib/settings/searchRules";

let db: Db;
const signal = new AbortController().signal;
const day = 86_400_000;
const iso = (offsetDays: number) => new Date(Date.now() - offsetDays * day).toISOString();

const cand = (id: string, title: string, location: string, posted = iso(1), extra: Partial<JobCandidate> = {}): JobCandidate => ({
  externalId: id, title, location, applyLink: `https://jobs.example.com/${id}`, postedAt: posted, ...extra,
});
function adapter(list: () => CandidateList | Promise<CandidateList>, hydrate?: FreeJobAdapter["hydrate"]): Record<string, FreeJobAdapter> {
  const a: FreeJobAdapter = { list: async () => list(), hydrate };
  return { lever: a, workday: a };
}
const listOf = (jobs: JobCandidate[], incomplete = false): CandidateList => Object.assign([...jobs], { incomplete });

beforeAll(async () => {
  process.env.SETTINGS_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  const pg = new PGlite();
  db = { query: async (t, p) => (await pg.query(t, p as unknown[])).rows as never };
  await migrate(db);
});
beforeEach(async () => {
  await db.query("DELETE FROM users");
  await db.query("DELETE FROM crawl_targets");
});

const rulesOf = (o: object) => normalizeSearchRules(o);

describe("targets", () => {
  it("gives the same key for the same config regardless of key order", () => {
    expect(targetKey({ adapter: "lever", slug: "a" } as never)).toBe(targetKey({ slug: "a", adapter: "lever" } as never));
    expect(targetKey({ adapter: "lever", slug: "a" } as never)).not.toBe(targetKey({ adapter: "lever", slug: "b" } as never));
  });
  it("narrows search-capable platforms by the user's locations, at most three", () => {
    const wd = { platform: "workday", config: { host: "h", tenant: "t", site: "s" } };
    const keys = targetsFor(wd, rulesOf({ locations: ["Abu Dhabi", "London", "Karachi", "Paris"] }));
    expect(keys).toHaveLength(3);
    expect(keys.map((k) => (k.config as Record<string, unknown>).searchText)).toEqual(["Abu Dhabi", "London", "Karachi"]);
    expect(targetsFor(wd, rulesOf({ countries: ["Abu Dhabi"] }))).toHaveLength(1);
    expect(targetsFor({ platform: "lever", config: { slug: "x" } }, rulesOf({ countries: ["United Arab Emirates"], locations: ["Abu Dhabi"] }))).toHaveLength(1);
  });
});

describe("crawling", () => {
  const target = targetsFor({ platform: "lever", config: { slug: "acme" } }, rulesOf({ countries: ["Abu Dhabi"] }))[0];
  const rows = async () => db.query<{ external_id: string }>("SELECT external_id FROM postings WHERE target_key=$1 ORDER BY 1", [target.key]);

  it("stores everything the site lists and updates on re-crawl", async () => {
    const out = await crawlTarget(db, target, adapter(() => listOf([cand("1", "Manager", "Abu Dhabi"), cand("2", "Chef", "Paris")])), signal);
    expect(out).toMatchObject({ ok: true, count: 2 });
    await crawlTarget(db, target, adapter(() => listOf([cand("1", "Senior Manager", "Abu Dhabi"), cand("2", "Chef", "Paris")])), signal);
    expect((await rows()).length).toBe(2);
    const [r] = await db.query<{ title: string }>("SELECT title FROM postings WHERE external_id='1'");
    expect(r.title).toBe("Senior Manager");
  });

  it("removes a posting only after it is missing from two complete crawls", async () => {
    const both = () => listOf([cand("1", "A", "x"), cand("2", "B", "x")]);
    await crawlTarget(db, target, adapter(both), signal, new Date(Date.now() - 3000));
    const one = () => listOf([cand("1", "A", "x")]);
    await crawlTarget(db, target, adapter(one), signal, new Date(Date.now() - 2000));
    expect((await rows()).map((r) => r.external_id)).toEqual(["1", "2"]); // one miss: kept
    await crawlTarget(db, target, adapter(one), signal, new Date(Date.now() - 1000));
    expect((await rows()).map((r) => r.external_id)).toEqual(["1"]); // two misses: closed
  });

  it("does not count misses when the crawl stopped at its page limit", async () => {
    await crawlTarget(db, target, adapter(() => listOf([cand("1", "A", "x"), cand("2", "B", "x")])), signal, new Date(Date.now() - 3000));
    for (let i = 0; i < 3; i++) {
      await crawlTarget(db, target, adapter(() => listOf([cand("1", "A", "x")], true)), signal, new Date(Date.now() - 2000 + i));
    }
    expect((await rows()).length).toBe(2);
  });

  it("keeps saved postings when a site suddenly lists nothing or fails", async () => {
    await crawlTarget(db, target, adapter(() => listOf([cand("1", "A", "x")])), signal);
    const empty = await crawlTarget(db, target, adapter(() => listOf([])), signal);
    expect(empty.ok).toBe(false);
    const boom = await crawlTarget(db, target, adapter(() => { throw new Error("down"); }), signal);
    expect(boom.ok).toBe(false);
    expect((await rows()).length).toBe(1);
    const [t] = await db.query<{ last_ok: boolean; last_error: string }>("SELECT last_ok, last_error FROM crawl_targets WHERE key=$1", [target.key]);
    expect(t.last_ok).toBe(false);
    expect(t.last_error).toBe("down");
  });

  it("respects the per-target cooldown", async () => {
    const calls = { n: 0 };
    const ad = adapter(() => { calls.n++; return listOf([cand("1", "A", "x")]); });
    await crawlStale(db, [target], ad, { signal });
    const second = await crawlStale(db, [target], ad, { signal });
    expect(calls.n).toBe(1);
    expect(second.skipped).toBe(1);
  });
});

describe("per-user view of the shared crawl", () => {
  async function follow(user: string, rules: object, employers: Array<[string, string, string]>) {
    await saveSettings(db, user, { searchRules: rules as Record<string, unknown> });
    for (const [name, platform, slug] of employers) await addEmployer(db, user, { name, platform, config: { slug } });
  }

  it("crawls an employer once for many users, and each user sees only their own matches", async () => {
    const listings = [
      cand("1", "Senior Manager, Finance", "Abu Dhabi, UAE"),
      cand("2", "Frontend Engineer", "London, UK"),
      cand("3", "Sales Assistant", "Abu Dhabi"),
      cand("4", "Director of Strategy", "Abu Dhabi", iso(80)),
    ];
    const calls = { n: 0 };
    const ad = adapter(() => { calls.n++; return listOf(listings); });
    const aliceRules = rulesOf({ countries: ["United Arab Emirates"], locations: ["Abu Dhabi"], titles: ["manager", "director"], excludeWords: ["assistant"], maxAgeDays: 30 });
    const bobRules = rulesOf({ countries: ["United Kingdom"], locations: ["London"], titles: ["Front-End Developer"] });
    await follow("alice", aliceRules, [["Acme", "lever", "acme"]]);
    await follow("bob", bobRules, [["Acme Ltd", "lever", "acme"]]);

    await refreshForUser(db, "alice", aliceRules, ad, signal);
    await refreshForUser(db, "bob", bobRules, ad, signal);
    expect(calls.n).toBe(1); // bob's refresh is covered by alice's crawl

    const a = await loadUserJobs(db, "alice", aliceRules);
    const b = await loadUserJobs(db, "bob", bobRules);
    expect(a.jobs.map((j) => j.title)).toEqual(["Senior Manager, Finance"]); // not the assistant, not the 80-day-old one
    expect(b.jobs.map((j) => j.title)).toEqual(["Frontend Engineer"]);
    expect(a.jobs[0].company).toBe("Acme");
    expect(b.jobs[0].company).toBe("Acme Ltd");
  });

  it("shows nothing for a user who follows no employers, and never another user's employers", async () => {
    const ad = adapter(() => listOf([cand("1", "Manager", "Abu Dhabi")]));
    await follow("alice", { countries: ["Abu Dhabi"] }, [["Acme", "lever", "acme"]]);
    await refreshForUser(db, "alice", rulesOf({ countries: ["Abu Dhabi"] }), ad, signal);
    expect((await loadUserJobs(db, "carol", rulesOf({ countries: ["Abu Dhabi"] }))).jobs).toEqual([]);
    expect((await loadUserJobs(db, "alice", rulesOf({ countries: ["Abu Dhabi"] }))).jobs).toHaveLength(1);
  });

  it("reports sites that failed", async () => {
    await follow("alice", { countries: ["Abu Dhabi"] }, [["Acme", "lever", "acme"]]);
    await refreshForUser(db, "alice", rulesOf({ countries: ["Abu Dhabi"] }), adapter(() => { throw new Error("nope"); }), signal);
    expect((await loadUserJobs(db, "alice", rulesOf({ countries: ["Abu Dhabi"] }))).failed).toEqual(["Acme"]);
  });

  it("matches sitemap-style postings with no location by the place words in their link", async () => {
    await follow("alice", { countries: ["United Arab Emirates"], locations: ["Abu Dhabi"] }, [["Acme", "lever", "acme"]]);
    const ad = adapter(() => listOf([
      cand("1", "Senior Manager", "", iso(1), { locationUnknown: true, applyLink: "https://x.com/Abu-Dhabi-Senior-Manager-123" }),
      cand("2", "Senior Manager", "", iso(1), { locationUnknown: true, applyLink: "https://x.com/Dubai-Senior-Manager-456" }),
    ]));
    const rules = rulesOf({ countries: ["United Arab Emirates"], locations: ["Abu Dhabi"] });
    await refreshForUser(db, "alice", rules, ad, signal);
    expect((await loadUserJobs(db, "alice", rules)).jobs.map((j) => j.applyLink)).toEqual(["https://x.com/Abu-Dhabi-Senior-Manager-123"]);
  });
});

describe("descriptions", () => {
  const target = targetsFor({ platform: "lever", config: { slug: "acme" } }, rulesOf({ countries: ["Abu Dhabi"] }))[0];

  it("uses the description the list gave, else reads it once and caches it", async () => {
    const calls = { n: 0 };
    const ad = adapter(
      () => listOf([cand("1", "A", "x", iso(1), { description: "from list" }), cand("2", "B", "x")]),
      async () => { calls.n++; return { description: "fetched text", location: "Abu Dhabi" }; },
    );
    await crawlTarget(db, target, ad, signal);
    const id = (ext: string) => `${target.key}_${ext}`;
    expect(await getJobDescription(db, id("1"), ad, signal)).toBe("from list");
    expect(await getJobDescription(db, id("2"), ad, signal)).toBe("fetched text");
    expect(await getJobDescription(db, id("2"), ad, signal)).toBe("fetched text");
    expect(calls.n).toBe(1);
    const [p] = await db.query<{ location: string }>("SELECT location FROM postings WHERE external_id='2'");
    expect(p.location).toBe("Abu Dhabi");
  });

  it("returns null for unknown or malformed ids", async () => {
    const ad = adapter(() => listOf([]));
    expect(await getJobDescription(db, "nonsense", ad, signal)).toBeNull();
    expect(await getJobDescription(db, "abcdef_missing", ad, signal)).toBeNull();
    expect(parseJobId("abc123_x_y")).toEqual({ key: "abc123", externalId: "x_y" });
    expect(parseJobId("../etc")).toBeNull();
  });
});
