import { randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { detectSource } from "@/lib/freeJobs/detectSource";
import { migrate } from "@/lib/db/migrate";
import type { Db } from "@/lib/db/types";
import { ValidationError } from "@/lib/settings/repo";
import {
  isRecentFor, matchesLocation, matchesTitle, normalizeSearchRules, describeRules,
} from "@/lib/settings/searchRules";
import { addEmployerFromUrl, eraseAccountData, loadSettings, updateSettings } from "@/lib/settings/service";

let db: Db;
const KEY = "sk-ant-api03-ABCDEFGHIJKLMNOP9999";

beforeAll(async () => {
  process.env.SETTINGS_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  const pg = new PGlite();
  db = { query: async (t, p) => (await pg.query(t, p as unknown[])).rows as never };
  await migrate(db);
});
beforeEach(async () => {
  await db.query("DELETE FROM users");
});

describe("normalizeSearchRules", () => {
  it("cleans, dedupes and bounds input", () => {
    const r = normalizeSearchRules({
      locations: [" Abu  Dhabi ", "abu dhabi", "", 5, "x".repeat(200)],
      titles: Array.from({ length: 50 }, (_, i) => `t${i}`),
      maxAgeDays: 9999,
      includeRemote: "yes",
    });
    expect(r.locations[0]).toBe("Abu Dhabi");
    expect(r.locations).toHaveLength(2);
    expect(r.locations[1]).toHaveLength(60);
    expect(r.titles).toHaveLength(30);
    expect(r.maxAgeDays).toBe(120);
    expect(r.includeRemote).toBe(false);
    expect(normalizeSearchRules(null).maxAgeDays).toBe(30);
    expect(normalizeSearchRules({ maxAgeDays: "abc" }).maxAgeDays).toBe(30);
  });
});

describe("matchers", () => {
  const rules = normalizeSearchRules({
    countries: ["United Arab Emirates"], locations: ["Abu Dhabi", "London"], includeRemote: true,
    titles: ["manager", "head of"], excludeWords: ["assistant"],
  });
  it("matches locations as whole words, plus remote when allowed", () => {
    expect(matchesLocation("Abu Dhabi, UAE", rules)).toBe(true);
    expect(matchesLocation("Greater London Area", rules)).toBe(true);
    expect(matchesLocation("Remote - Europe", rules)).toBe(true);
    expect(matchesLocation("Dubai", rules)).toBe(false);
    expect(matchesLocation("Londonderry", rules)).toBe(false);
    expect(matchesLocation("Dubai", normalizeSearchRules({}))).toBe(true); // no rule set
  });
  it("matches titles with include and exclude words", () => {
    expect(matchesTitle("Senior Manager, Finance", rules)).toBe(true);
    expect(matchesTitle("Head of Engineering", rules)).toBe(true);
    expect(matchesTitle("Assistant Manager", rules)).toBe(false);
    expect(matchesTitle("Software Engineer", rules)).toBe(false);
  });
  it("is safe against regex characters in user input", () => {
    const r = normalizeSearchRules({ titles: ["c++ (lead)", ".*"] });
    expect(matchesTitle("Senior C++ (Lead) developer", r)).toBe(true);
    expect(matchesTitle("anything", r)).toBe(false);
  });
  it("applies the user's age window", () => {
    const now = Date.parse("2026-12-10");
    const r = normalizeSearchRules({ maxAgeDays: 7 });
    expect(isRecentFor("2026-12-05", r, now)).toBe(true);
    expect(isRecentFor("2026-11-01", r, now)).toBe(false);
    expect(isRecentFor(null, r, now)).toBe(true);
  });
  it("describes the rules in plain words", () => {
    expect(describeRules(rules).headline).toContain("United Arab Emirates, Abu Dhabi, London");
    expect(describeRules(normalizeSearchRules({})).headline).toContain("Find the right jobs");
    expect(describeRules(normalizeSearchRules({ countries: ["Malaysia"] })).headline).toContain("Malaysia");
  });
});

describe("title spelling variants", () => {
  const m = (title: string, rules: object) => matchesTitle(title, normalizeSearchRules(rules));
  it("treats Front-End, Frontend and Front End as one", () => {
    for (const term of ["Front-End Developer", "Frontend Developer", "front end developer"]) {
      for (const title of ["Senior Front-End Developer", "FrontEnd Developer (React)", "Front End Developer", "Frontend developer - Remote"]) {
        expect(m(title, { titles: [term] }), `${term} vs ${title}`).toBe(true);
      }
    }
  });
  it("treats Developer and Engineer alike unless switched off", () => {
    expect(m("Front-End Engineer", { titles: ["Frontend Developer"] })).toBe(true);
    expect(m("Software Engineers", { titles: ["software developer"] })).toBe(true);
    expect(m("Front-End Engineer", { titles: ["Frontend Developer"], similarRoles: false })).toBe(false);
    expect(m("Front-End Developer", { titles: ["Frontend Developer"], similarRoles: false })).toBe(true);
  });
  it("understands common abbreviations and punctuation", () => {
    expect(m("Sr. Product Mgr", { titles: ["Senior Product Manager"] })).toBe(true);
    expect(m("VP, Engineering", { titles: ["Vice President"] })).toBe(true);
    expect(m("DevOps Engineer", { titles: ["Dev-Ops Engineer"] })).toBe(true);
    expect(m("Jr. Designer", { excludeWords: ["Junior"] })).toBe(false);
    expect(m("Data & Analytics Lead", { titles: ["data and analytics"] })).toBe(true);
  });
  it("still needs whole words and does not over-match", () => {
    expect(m("Misleading Title", { titles: ["lead"] })).toBe(false);
    expect(m("Backend Developer", { titles: ["Frontend Developer"] })).toBe(false);
    expect(m("Sales Manager", { titles: ["Frontend Developer"] })).toBe(false);
  });
});

describe("detectSource", () => {
  it("reads supported platforms from the URL", () => {
    expect(detectSource("https://jobs.lever.co/aldar/abc")).toEqual({ adapter: "lever", slug: "aldar" });
    expect(detectSource("https://boards.greenhouse.io/acme")).toEqual({ adapter: "greenhouse", slug: "acme" });
    expect(detectSource("https://jobs.smartrecruiters.com/Masdar/1")).toEqual({ adapter: "smartrecruiters", companyId: "Masdar" });
    expect(detectSource("https://apply.workable.com/adia/")).toEqual({ adapter: "workable", account: "adia" });
    expect(detectSource("https://thales.wd3.myworkdayjobs.com/en-US/Careers/job/x")).toEqual({
      adapter: "workday", host: "thales.wd3.myworkdayjobs.com", tenant: "thales", site: "Careers",
    });
    expect(detectSource("https://abc.fa.em2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1/job/5")).toEqual({
      adapter: "oracle", host: "abc.fa.em2.oraclecloud.com", site: "CX_1",
    });
  });
  it("rejects unsupported, non-https and malformed URLs", () => {
    expect(detectSource("https://example.com/careers")).toBeNull();
    expect(detectSource("http://jobs.lever.co/aldar")).toBeNull();
    expect(detectSource("not a url")).toBeNull();
    expect(detectSource("https://jobs.lever.co.evil.com/aldar")).toBeNull();
  });
});

describe("settings service", () => {
  it("loads defaults for a new user", async () => {
    const s = await loadSettings(db, "u1");
    expect(s.searchRules.maxAgeDays).toBe(30);
    expect(s.claudeModel).toBe("claude-sonnet-5-5");
    expect(s.employers).toEqual([]);
  });

  it("saves rules, LinkedIn, model and a masked key; ignores unknown fields", async () => {
    const s = await updateSettings(db, "u1", {
      searchRules: { locations: ["Karachi"], titles: ["engineer"] },
      linkedinEnabled: true,
      claudeModel: "claude-opus-5-5",
      claudeKey: KEY,
      userId: "someone-else", // must be ignored
      isAdmin: true,
    });
    expect(s.searchRules.locations).toEqual(["Karachi"]);
    expect(s.linkedinEnabled).toBe(true);
    expect(s.claudeKeyMasked).toBe("sk-…9999");
    expect(JSON.stringify(s)).not.toContain(KEY);
    expect((await loadSettings(db, "someone-else")).searchRules.locations).toEqual([]);
  });

  it("rejects an unknown model and a non-string key", async () => {
    await expect(updateSettings(db, "u1", { claudeModel: "gpt-9" })).rejects.toBeInstanceOf(ValidationError);
    await expect(updateSettings(db, "u1", { claudeKey: 123 })).rejects.toBeInstanceOf(ValidationError);
  });

  it("adds an employer from a career URL and refuses unsupported sites", async () => {
    const e = await addEmployerFromUrl(db, "u1", "Aldar", "https://jobs.lever.co/aldar");
    expect(e.platform).toBe("lever");
    expect(e.config).toEqual({ slug: "aldar" });
    await expect(addEmployerFromUrl(db, "u1", "Foo", "https://foo.com/jobs")).rejects.toBeInstanceOf(ValidationError);
    expect((await loadSettings(db, "u2")).employers).toEqual([]);
  });

  it("erases account data only with the confirmation word", async () => {
    await updateSettings(db, "u1", { claudeKey: KEY });
    await expect(eraseAccountData(db, "u1", "yes")).rejects.toBeInstanceOf(ValidationError);
    await eraseAccountData(db, "u1", "DELETE");
    expect(await db.query("SELECT 1 FROM users WHERE id='u1'")).toEqual([]);
  });
});
