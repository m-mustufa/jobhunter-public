import { randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { migrate } from "@/lib/db/migrate";
import type { Db } from "@/lib/db/types";
import { profile } from "../fixtures/cv";

const h = vi.hoisted(() => ({
  db: null as unknown as Db,
  user: "alice" as string | null,
  list: vi.fn(),
}));

vi.mock("@/lib/db/ready", () => ({ getReadyDb: async () => h.db }));
vi.mock("@/lib/auth/requireUser", () => {
  class UnauthorizedError extends Error {}
  return {
    UnauthorizedError,
    requireUser: async () => {
      if (!h.user) throw new UnauthorizedError();
      return h.user;
    },
    toErrorResponse: (e: unknown) => {
      if (e instanceof UnauthorizedError) return Response.json({ error: "Sign in required" }, { status: 401 });
      throw e;
    },
  };
});
vi.mock("@/lib/freeJobs/adapters", () => {
  const lever = { list: (...a: unknown[]) => h.list(...a), hydrate: async () => ({ description: "full text ".repeat(40) }) };
  return { ADAPTERS: { lever } };
});

import { GET as getProfile, PUT as putProfile } from "@/app/api/profile/route";
import { GET as getJobs } from "@/app/api/jobs/route";
import { GET as getDescription } from "@/app/api/jobs/description/route";
import { POST as postRecommendations } from "@/app/api/jobs/recommendations/route";
import { GET as cronGet, POST as cronPost } from "@/app/api/cron/sync/route";
import { addEmployer, saveSettings } from "@/lib/settings/repo";

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (url: string, method: string, body: unknown) =>
  req(url, { method, headers: { "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) });
const day = 86_400_000;
const posting = (id: string, title: string, location: string) => ({
  externalId: id, title, location, applyLink: `https://x.com/${id}`, postedAt: new Date(Date.now() - day).toISOString(),
});
const listOf = (items: object[]) => Object.assign([...items], { incomplete: false });

beforeAll(async () => {
  process.env.SETTINGS_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  const pg = new PGlite();
  h.db = { query: async (t, p) => (await pg.query(t, p as unknown[])).rows as never };
  await migrate(h.db);
});
beforeEach(async () => {
  h.user = "alice";
  h.list.mockReset();
  await h.db.query("DELETE FROM users");
  await h.db.query("DELETE FROM crawl_targets");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function setup(user: string, rules: object) {
  await saveSettings(h.db, user, { searchRules: rules as Record<string, unknown> });
  await addEmployer(h.db, user, { name: "Acme", platform: "lever", config: { slug: "acme" } });
}

describe("/api/profile is per user", () => {
  it("starts empty and stores only the caller's own profile", async () => {
    expect(await (await getProfile()).json()).toEqual({ found: false });
    const saved = await putProfile(json("/api/profile", "PUT", { profile, masterCV: "alice CV" }));
    expect(saved.status).toBe(200);
    expect((await (await getProfile()).json()).masterCV).toBe("alice CV");
    h.user = "bob";
    expect(await (await getProfile()).json()).toEqual({ found: false });
    await putProfile(json("/api/profile", "PUT", { profile, masterCV: "bob CV" }));
    h.user = "alice";
    expect((await (await getProfile()).json()).masterCV).toBe("alice CV");
  });

  it("stores only known profile fields and rejects bad bodies", async () => {
    await putProfile(json("/api/profile", "PUT", { profile: { ...profile, skills: "x", injected: "<script>" }, masterCV: "m" }));
    const body = await (await getProfile()).json();
    expect(body.profile.skills).toEqual([]);
    expect(body.profile).not.toHaveProperty("injected");
    for (const bad of ["{nope", { masterCV: "x" }, { profile, masterCV: 5 }, {}]) {
      expect((await putProfile(json("/api/profile", "PUT", bad))).status).toBe(400);
    }
  });

  it("refuses an oversized profile and needs a signed-in user", async () => {
    const huge = { ...profile, summary: "a".repeat(700_000) };
    expect((await putProfile(json("/api/profile", "PUT", { profile: huge, masterCV: "m" }))).status).toBe(413);
    h.user = null;
    expect((await getProfile()).status).toBe(401);
    expect((await putProfile(json("/api/profile", "PUT", { profile, masterCV: "m" }))).status).toBe(401);
  });
});

describe("GET /api/jobs", () => {
  it("needs sign-in", async () => {
    h.user = null;
    expect((await getJobs(req("/api/jobs"))).status).toBe(401);
  });

  it("lists nothing and does no crawling until the user has chosen a country", async () => {
    const empty = await (await getJobs(req("/api/jobs"))).json();
    expect(empty).toMatchObject({ jobs: [], needsSetup: true });
    await setup("alice", { titles: ["manager"] }); // employer followed, but still no country
    const body = await (await getJobs(req("/api/jobs?refresh=1"))).json();
    expect(body).toMatchObject({ jobs: [], needsSetup: true });
    expect(h.list).not.toHaveBeenCalled();
  });

  it("tells a user with a country but no employers to add employers, and does no crawling", async () => {
    await saveSettings(h.db, "alice", { searchRules: { countries: ["Malaysia"] } });
    const body = await (await getJobs(req("/api/jobs"))).json();
    expect(body.jobs).toEqual([]);
    expect(body.needsSetup).toBeUndefined();
    expect(body.note).toMatch(/Settings/);
    expect(h.list).not.toHaveBeenCalled();
  });

  it("returns only jobs matching the caller's rules, reading the site once for two users", async () => {
    h.list.mockResolvedValue(listOf([
      posting("1", "Senior Manager", "Abu Dhabi, UAE"),
      posting("2", "Front-End Engineer", "London, UK"),
    ]));
    await setup("alice", { countries: ["United Arab Emirates"], locations: ["Abu Dhabi"], titles: ["manager"] });
    await setup("bob", { countries: ["United Kingdom"], locations: ["London"], titles: ["Frontend Developer"] });

    const a = await (await getJobs(req("/api/jobs"))).json();
    expect(a.jobs.map((j: { title: string }) => j.title)).toEqual(["Senior Manager"]);
    expect(a.jobs[0].description).toBe("");
    h.user = "bob";
    const b = await (await getJobs(req("/api/jobs"))).json();
    expect(b.jobs.map((j: { title: string }) => j.title)).toEqual(["Front-End Engineer"]);
    expect(h.list).toHaveBeenCalledTimes(1);
  });

  it("reports an unreachable site and keeps what it has", async () => {
    await setup("alice", { countries: ["Abu Dhabi"] });
    h.list.mockRejectedValue(new Error("down"));
    const body = await (await getJobs(req("/api/jobs?refresh=1"))).json();
    expect(body.note).toMatch(/Could not reach: Acme/);
  });

  it("shows only saved LinkedIn jobs for ?source=linkedin, and asks to turn LinkedIn on first", async () => {
    await saveSettings(h.db, "alice", { searchRules: { countries: ["Malaysia"], titles: ["Frontend Developer"] } });
    const off = await (await getJobs(req("/api/jobs?source=linkedin"))).json();
    expect(off.jobs).toEqual([]);
    expect(off.note).toMatch(/Turn on LinkedIn/);
    await saveSettings(h.db, "alice", { linkedinEnabled: true });
    const on = await (await getJobs(req("/api/jobs?source=linkedin"))).json();
    expect(on.jobs).toEqual([]);
    expect(on.note).toMatch(/No LinkedIn jobs saved yet/);
    expect(h.list).not.toHaveBeenCalled();
  });
});

describe("/api/jobs/description and recommendations", () => {
  it("reads a description once from the site, and 404s for unknown ids", async () => {
    h.list.mockResolvedValue(listOf([posting("1", "Senior Manager", "Abu Dhabi")]));
    await setup("alice", { countries: ["Abu Dhabi"] });
    const [job] = (await (await getJobs(req("/api/jobs"))).json()).jobs;
    const res = await getDescription(req(`/api/jobs/description?id=${encodeURIComponent(job.id)}`));
    expect((await res.json()).description).toContain("full text");
    expect((await getDescription(req("/api/jobs/description?id=abc_nope"))).status).toBe(404);
    expect((await getDescription(req("/api/jobs/description"))).status).toBe(400);
    h.user = null;
    expect((await getDescription(req(`/api/jobs/description?id=${job.id}`))).status).toBe(401);
  });

  it("scores only the caller's own jobs", async () => {
    h.list.mockResolvedValue(listOf([posting("1", "Senior Manager", "Abu Dhabi")]));
    await setup("alice", { countries: ["Abu Dhabi"] });
    await getJobs(req("/api/jobs"));
    const mine = await (await postRecommendations(json("/api/jobs/recommendations", "POST", { profile }))).json();
    expect(Object.keys(mine.recommendations)).toHaveLength(1);
    h.user = "carol";
    const none = await (await postRecommendations(json("/api/jobs/recommendations", "POST", { profile }))).json();
    expect(none.recommendations).toEqual({});
    expect((await postRecommendations(json("/api/jobs/recommendations", "POST", {}))).status).toBe(400);
  });
});

describe("/api/cron/sync", () => {
  const auth = (secret?: string) => req("/api/cron/sync", { method: "POST", headers: secret ? { authorization: `Bearer ${secret}` } : {} });

  it("fails closed without a secret, rejects a wrong one, and crawls every followed site for a right one", async () => {
    expect((await cronPost(auth("x"))).status).toBe(503);
    vi.stubEnv("CRON_SECRET", "s3cret-value");
    expect((await cronPost(auth())).status).toBe(401);
    expect((await cronGet(req("/api/cron/sync", { headers: { authorization: "Bearer nope" } }))).status).toBe(401);

    h.list.mockResolvedValue(listOf([posting("1", "Manager", "Abu Dhabi")]));
    await setup("alice", { countries: ["Abu Dhabi"] });
    await setup("bob", {});
    const res = await cronPost(auth("s3cret-value"));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ran: true, crawled: 1, failed: 0 });
    expect(h.list).toHaveBeenCalledTimes(1); // one shared site, two followers
    expect(await (await cronPost(auth("s3cret-value"))).json()).toMatchObject({ ran: false, crawled: 0 });
  });
});

describe("rate limits on the routes", () => {
  it("answers 429 with Retry-After once refreshes pass the hourly limit, per user", async () => {
    h.list.mockResolvedValue(listOf([posting("1", "Manager", "Abu Dhabi")]));
    await setup("alice", { countries: ["Abu Dhabi"] });
    let last: Response | null = null;
    for (let i = 0; i < 41; i++) last = await getJobs(req("/api/jobs?refresh=1"));
    expect(last!.status).toBe(429);
    expect(Number(last!.headers.get("retry-after"))).toBeGreaterThan(0);
    h.user = "bob";
    expect((await getJobs(req("/api/jobs?refresh=1"))).status).toBe(200);
  });
});
