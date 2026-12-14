import { describe, expect, it } from "vitest";
import { countryTerms } from "@/lib/data/countries";
import {
  describeRules, effectiveMaxAgeDays, isRecentFor, matchesLocation, needsSetup, normalizeSearchRules,
} from "@/lib/settings/searchRules";

const rules = (o: object) => normalizeSearchRules(o);

describe("country setup", () => {
  it("needs setup until a country is chosen", () => {
    expect(needsSetup(rules({}))).toBe(true);
    expect(needsSetup(rules({ locations: ["London"] }))).toBe(true);
    expect(needsSetup(rules({ worldwide: true }))).toBe(true);
    expect(needsSetup(rules({ countries: ["Malaysia"] }))).toBe(false);
  });

  it("cleans the country list and defaults worldwide off", () => {
    const r = rules({ countries: [" Malaysia ", "malaysia", "", 3, "Thailand"], worldwide: "yes" });
    expect(r.countries).toEqual(["Malaysia", "Thailand"]);
    expect(r.worldwide).toBe(false);
    expect(rules({ worldwide: true }).worldwide).toBe(true);
  });

  it("matches a job by country name or one of its known places", () => {
    const r = rules({ countries: ["Malaysia", "Thailand"] });
    expect(matchesLocation("Kuala Lumpur, Malaysia", r)).toBe(true);
    expect(matchesLocation("Petaling Jaya", r)).toBe(true);
    expect(matchesLocation("Bangkok", r)).toBe(true);
    expect(matchesLocation("Singapore", r)).toBe(false);
    expect(matchesLocation("Dubai, UAE", r)).toBe(false);
  });

  it("adds extra cities on top of the countries", () => {
    const r = rules({ countries: ["Malaysia"], locations: ["Singapore"] });
    expect(matchesLocation("Singapore", r)).toBe(true);
    expect(matchesLocation("Penang", r)).toBe(true);
    expect(matchesLocation("London", r)).toBe(false);
  });

  it("worldwide ignores the countries and looks back at most 14 days", () => {
    const now = Date.parse("2026-12-13T00:00:00Z");
    const r = rules({ countries: ["Malaysia"], worldwide: true, maxAgeDays: 30 });
    expect(matchesLocation("Dubai, UAE", r)).toBe(true);
    expect(effectiveMaxAgeDays(r)).toBe(14);
    expect(isRecentFor("2026-12-05", r, now)).toBe(true);
    expect(isRecentFor("2026-11-20", r, now)).toBe(false);
    expect(effectiveMaxAgeDays(rules({ maxAgeDays: 7, worldwide: true }))).toBe(7);
    expect(effectiveMaxAgeDays(rules({ maxAgeDays: 30 }))).toBe(30);
  });

  it("describes worldwide and country searches", () => {
    expect(describeRules(rules({ countries: ["Malaysia"], worldwide: true })).headline).toContain("the world");
    expect(describeRules(rules({ countries: ["Malaysia", "Thailand"] })).headline).toContain("Malaysia, Thailand");
  });

  it("drops an extra location that is already a chosen country", () => {
    const r = rules({ countries: ["Malaysia"], locations: ["malaysia", "Penang"] });
    expect(r.locations).toEqual(["Penang"]);
  });

  it("does not repeat a place that is both a country and an extra location", () => {
    const h = describeRules(rules({ countries: ["Malaysia", "Thailand"], locations: ["malaysia", "Thailand", "Penang"] })).headline;
    expect(h).toContain("Malaysia, Thailand, Penang.");
  });

  it("countryTerms always includes the country name", () => {
    expect(countryTerms("Malaysia")).toContain("Kuala Lumpur");
    expect(countryTerms("Brazil")).toEqual(["Brazil"]);
  });
});
