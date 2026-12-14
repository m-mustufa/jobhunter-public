import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { migrate } from "@/lib/db/migrate";
import type { Db } from "@/lib/db/types";
import { crawlLinkedInDue, getJobDescription, loadUserJobs, refreshForUser } from "@/lib/crawl/service";
import { linkedinTargetsFor } from "@/lib/crawl/targets";
import { linkedin, parseDescriptionHtml, parseSearchCards, searchUrl } from "@/lib/freeJobs/linkedin";
import type { FreeJobAdapter, FreeJobSource } from "@/lib/freeJobs/types";
import { addEmployer, saveSettings } from "@/lib/settings/repo";
import { normalizeSearchRules } from "@/lib/settings/searchRules";

const signal = new AbortController().signal;
const rulesOf = (o: object) => normalizeSearchRules(o);

const card = (id: string, title: string, company: string, location: string, date = "2026-12-10") => `
  <li><div class="base-card" data-entity-urn="urn:li:jobPosting:${id}">
    <a class="base-card__full-link" href="https://my.linkedin.com/jobs/view/x-${id}?trk=1"></a>
    <h3 class="base-search-card__title"> ${title} </h3>
    <h4 class="base-search-card__subtitle"> ${company} </h4>
    <span class="job-search-card__location"> ${location} </span>
    <time datetime="${date}">2 days ago</time></div></li>`;
const page = (...cards: string[]) => `<ul>${cards.join("")}</ul>`;
const tenCards = (from: number) => page(...Array.from({ length: 10 }, (_, i) => card(String(1000000 + from + i), "Frontend Developer", "Acme", "Kuala Lumpur, Malaysia")));

describe("parsing", () => {
  it("reads job cards without any country or title filtering", () => {
    const cards = parseSearchCards(page(card("3900000001", "Frontend Developer", "Grab", "Kuala Lumpur, Malaysia"), card("3900000002", "Chef", "Hilton", "Bangkok, Thailand")));
    expect(cards.map((c) => [c.externalId, c.title, c.company, c.location, c.postedAt])).toEqual([
      ["3900000001", "Frontend Developer", "Grab", "Kuala Lumpur, Malaysia", "2026-12-10"],
      ["3900000002", "Chef", "Hilton", "Bangkok, Thailand", "2026-12-10"],
    ]);
    expect(cards[0].applyLink).toBe("https://www.linkedin.com/jobs/view/3900000001");
  });
  it("skips cards with no id, title or company", () => {
    expect(parseSearchCards("<ul><li><h3 class='base-search-card__title'>x</h3></li></ul>")).toEqual([]);
  });
  it("turns a description page into plain text", () => {
    const html = `<div class="description__text"><div class="show-more-less-html__markup"><p>About us</p><ul><li>React</li><li>Node</li></ul></div></div>`;
    expect(parseDescriptionHtml(html)).toContain("About us");
    expect(parseDescriptionHtml(html)).toContain("- React");
    expect(parseDescriptionHtml("<div></div>")).toBe("");
  });
  it("builds a search by place id, or by name when there is no id", () => {
    const withId = new URL(searchUrl({ keywords: "frontend developer", geoId: "106808692" }, 10));
    expect(withId.searchParams.get("geoId")).toBe("106808692");
    expect(withId.searchParams.get("location")).toBeNull();
    expect(withId.searchParams.get("start")).toBe("10");
    expect(withId.searchParams.get("sortBy")).toBe("DD");
    const byName = new URL(searchUrl({ location: "Pakistan" }, 0));
    expect(byName.searchParams.get("location")).toBe("Pakistan");
    expect(byName.searchParams.get("keywords")).toBeNull();
  });
});

describe("targets", () => {
  it("makes one search per title and country, shared by users with the same choices", () => {
    const a = linkedinTargetsFor(rulesOf({ countries: ["Malaysia", "Thailand"], titles: ["Frontend Developer", "React"] }));
    expect(a).toHaveLength(4);
    expect(a.every((t) => t.adapter === "linkedin")).toBe(true);
    const b = linkedinTargetsFor(rulesOf({ countries: ["Thailand", "Malaysia"], titles: ["React", "Frontend Developer"], fields: ["Banking"] }));
    expect(b.map((t) => t.key).sort()).toEqual(a.map((t) => t.key).sort());
  });
  it("uses the known place id, else the country name, and limits the number of searches", () => {
    const [mal] = linkedinTargetsFor(rulesOf({ countries: ["Malaysia"], titles: ["Dev"] }));
    expect(mal.config).toMatchObject({ geoId: "106808692", keywords: "Dev" });
    const [pk] = linkedinTargetsFor(rulesOf({ countries: ["Pakistan"], titles: ["Dev"] }));
    expect(pk.config).toMatchObject({ location: "Pakistan" });
    expect(pk.config.geoId).toBeUndefined();
    expect(linkedinTargetsFor(rulesOf({ countries: ["A", "B", "C", "D", "E", "F", "G"], titles: ["1", "2", "3", "4"] }))).toHaveLength(15);
  });
  it("searches the whole world in worldwide mode, and once per place when there are no titles", () => {
    const w = linkedinTargetsFor(rulesOf({ countries: ["Malaysia"], worldwide: true, titles: ["Dev"] }));
    expect(w).toHaveLength(1);
    expect(w[0].config.geoId).toBe("92000000");
    expect(linkedinTargetsFor(rulesOf({ countries: ["Malaysia", "Thailand"] }))).toHaveLength(2);
  });
});

describe("adapter", () => {
  const source = { adapter: "linkedin", keywords: "frontend", geoId: "106808692", id: "k", employer: "k" } as FreeJobSource;
  let fetchMock: ReturnType<typeof vi.fn>;
  const ok = (body: string) => new Response(body, { status: 200 });
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const run = async (src = source) => {
    const p = linkedin.list(src, signal);
    await vi.runAllTimersAsync();
    return p;
  };

  it("reads pages until a short page, and never calls the list complete", async () => {
    fetchMock.mockResolvedValueOnce(ok(tenCards(0))).mockResolvedValueOnce(ok(page(card("2000001", "Dev", "B", "X"))));
    const list = await run();
    expect(list).toHaveLength(11);
    expect(list.incomplete).toBe(true);
    expect(list[0]).toMatchObject({ company: "Acme" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("reads at most three pages", async () => {
    fetchMock.mockImplementation(async () => ok(tenCards(Math.floor(Math.random() * 1e6))));
    await run();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
  it("keeps what it read when LinkedIn blocks it part-way", async () => {
    fetchMock.mockResolvedValueOnce(ok(tenCards(0))).mockResolvedValueOnce(new Response("", { status: 429 }));
    const list = await run();
    expect(list).toHaveLength(10);
  });
  it("retries a first-request 429 once, then gives up with an error", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 429 })).mockResolvedValueOnce(ok(page(card("2000002", "Dev", "B", "X"))));
    expect(await run()).toHaveLength(1);
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => new Response("", { status: 429 }));
    const p = linkedin.list(source, signal);
    const settled = p.catch((e: Error) => e);
    await vi.runAllTimersAsync();
    expect(String(await settled)).toMatch(/blocked/i);
  });
  it("rejects a bad job id when reading a description", async () => {
    await expect(linkedin.hydrate!(source, { externalId: "abc", title: "", location: "", applyLink: "", postedAt: null }, signal)).rejects.toThrow(/Invalid/);
  });
});

describe("LinkedIn jobs in the shared crawl", () => {
  let db: Db;
  const calls = { n: 0 };
  const posted = new Date(Date.now() - 86_400_000).toISOString();
  const cand = (id: string, title: string, company: string, location: string) => ({ externalId: id, title, company, location, applyLink: `https://www.linkedin.com/jobs/view/${id}`, postedAt: posted });
  const adapters = (): Record<string, FreeJobAdapter> => ({
    linkedin: {
      list: async (src) => {
        calls.n += 1;
        const geo = (src as { geoId?: string }).geoId;
        return Object.assign(
          geo === "106808692"
            ? [cand("111111", "Frontend Developer", "Grab", "Kuala Lumpur, Malaysia"), cand("111112", "Chef", "Hilton", "Kuala Lumpur, Malaysia")]
            : [cand("222222", "Frontend Developer", "Agoda", "Bangkok, Thailand")],
          { incomplete: true },
        );
      },
      hydrate: async () => ({ description: "A LinkedIn job description. ".repeat(10) }),
    },
  });

  beforeAll(async () => {
    const pg = new PGlite();
    db = { query: async (t, p) => (await pg.query(t, p as unknown[])).rows as never };
    await migrate(db);
  });
  beforeEach(async () => {
    calls.n = 0;
    await db.query("DELETE FROM users");
    await db.query("DELETE FROM crawl_targets");
  });

  async function user(id: string, rules: object, linkedinEnabled: boolean) {
    await saveSettings(db, id, { searchRules: rules as Record<string, unknown>, linkedinEnabled });
  }

  it("crawls only searches wanted by users who turned LinkedIn on and chose a country", async () => {
    await user("on", { countries: ["Malaysia"], titles: ["Frontend Developer"] }, true);
    await user("off", { countries: ["Thailand"], titles: ["Frontend Developer"] }, false);
    await user("nocountry", { titles: ["Frontend Developer"] }, true);
    const out = await crawlLinkedInDue(db, adapters(), signal, { cooldownMs: 0, limit: 10 });
    expect(out.outcomes).toHaveLength(1);
    expect(calls.n).toBe(1);
  });

  it("shows a user their own LinkedIn jobs with the company and source, filtered by their titles and countries", async () => {
    await user("alice", { countries: ["Malaysia"], titles: ["Frontend Developer"] }, true);
    await user("bob", { countries: ["Thailand"], titles: ["Frontend Developer"] }, true);
    await crawlLinkedInDue(db, adapters(), signal, { cooldownMs: 0, limit: 10 });
    const a = await loadUserJobs(db, "alice", rulesOf({ countries: ["Malaysia"], titles: ["Frontend Developer"] }), { linkedin: true });
    expect(a.jobs.map((j) => [j.title, j.company, j.source, j.directEmployer])).toEqual([["Frontend Developer", "Grab", "LinkedIn", false]]);
    const b = await loadUserJobs(db, "bob", rulesOf({ countries: ["Thailand"], titles: ["Frontend Developer"] }), { linkedin: true });
    expect(b.jobs.map((j) => j.company)).toEqual(["Agoda"]);
    const off = await loadUserJobs(db, "alice", rulesOf({ countries: ["Malaysia"], titles: ["Frontend Developer"] }), { linkedin: false });
    expect(off.jobs).toEqual([]);
  });

  it("shows a posting once even when two of the user's searches both found it", async () => {
    const rules = { countries: ["Malaysia"], titles: ["Frontend Developer", "Chef"] };
    await user("alice", rules, true);
    await crawlLinkedInDue(db, adapters(), signal, { cooldownMs: 0, limit: 10 });
    expect(calls.n).toBe(2); // two searches, each returned the same two postings
    const jobs = (await loadUserJobs(db, "alice", rulesOf(rules), { linkedin: true })).jobs;
    expect(jobs.map((j) => j.title).sort()).toEqual(["Chef", "Frontend Developer"]);
  });

  it("a request-time refresh never calls LinkedIn", async () => {
    await user("alice", { countries: ["Malaysia"], titles: ["Frontend Developer"] }, true);
    await addEmployer(db, "alice", { name: "Acme", platform: "lever", config: { slug: "acme" } });
    const list = vi.fn(async () => Object.assign([], { incomplete: false }));
    await refreshForUser(db, "alice", rulesOf({ countries: ["Malaysia"] }), { ...adapters(), lever: { list } }, signal);
    expect(calls.n).toBe(0);
  });

  it("reads a LinkedIn job's description once, when it is opened", async () => {
    await user("alice", { countries: ["Malaysia"], titles: ["Frontend Developer"] }, true);
    await crawlLinkedInDue(db, adapters(), signal, { cooldownMs: 0, limit: 10 });
    const [job] = (await loadUserJobs(db, "alice", rulesOf({ countries: ["Malaysia"], titles: ["Frontend Developer"] }), { linkedin: true })).jobs;
    expect(await getJobDescription(db, job.id, adapters(), signal)).toContain("LinkedIn job description");
  });
});
