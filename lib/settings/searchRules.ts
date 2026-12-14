// A user's own search rules. Replaces the Abu Dhabi / management-title rules that used to be hardcoded.
import { countryTerms } from "@/lib/data/countries";

export type SearchRules = {
  /** Countries the user searches in. Nothing is listed until at least one is chosen. */
  countries: string[];
  /** Ignore the country filter and show the most relevant jobs from the past 14 days everywhere. */
  worldwide: boolean;
  /** City, region or country names. A job matches when its location text contains one. */
  locations: string[];
  includeRemote: boolean;
  /** Title words/phrases to keep (any match). Empty means every title. */
  titles: string[];
  /** Title words/phrases that remove a job even if it matched. */
  excludeWords: string[];
  /** Industries the user cares about (used by the "fields" filter). */
  fields: string[];
  /** Treat Developer, Engineer and Programmer as the same word when matching titles. */
  similarRoles: boolean;
  maxAgeDays: number;
};

export const DEFAULT_SEARCH_RULES: SearchRules = {
  countries: [],
  worldwide: false,
  locations: [],
  includeRemote: false,
  titles: [],
  excludeWords: [],
  fields: [],
  similarRoles: true,
  maxAgeDays: 30,
};

export const RULE_LIMITS = { items: 30, itemLength: 60, minAge: 1, maxAge: 120 } as const;
/** Worldwide mode only looks this far back. */
export const WORLDWIDE_MAX_AGE_DAYS = 14;

function cleanList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of value) {
    if (typeof raw !== "string") continue;
    const item = raw.replace(/\s+/g, " ").trim().slice(0, RULE_LIMITS.itemLength);
    const key = item.toLowerCase();
    if (!item || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= RULE_LIMITS.items) break;
  }
  return out;
}

/** Turns anything stored or submitted into a safe, complete SearchRules. */
export function normalizeSearchRules(input: unknown): SearchRules {
  const o = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const age = Number(o.maxAgeDays);
  const countries = cleanList(o.countries);
  const chosen = new Set(countries.map((c) => c.toLowerCase()));
  return {
    countries,
    worldwide: o.worldwide === true,
    // A place that is already a chosen country is not repeated as an extra city.
    locations: cleanList(o.locations).filter((l) => !chosen.has(l.toLowerCase())),
    includeRemote: o.includeRemote === true,
    titles: cleanList(o.titles),
    excludeWords: cleanList(o.excludeWords),
    fields: cleanList(o.fields),
    similarRoles: o.similarRoles !== false,
    maxAgeDays: Number.isFinite(age)
      ? Math.min(RULE_LIMITS.maxAge, Math.max(RULE_LIMITS.minAge, Math.round(age)))
      : DEFAULT_SEARCH_RULES.maxAgeDays,
  };
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Makes spelling variants compare equal, on both the user's words and the job title:
 * "Front-End", "Frontend" and "Front End" become one form; "Sr." = "Senior"; "Mgr" = "Manager";
 * punctuation and extra spaces are ignored. With `similarRoles`, "Developer", "Engineer" and
 * "Programmer" also become one word.
 */
export function canonicalTitle(input: string, similarRoles = true): string {
  let t = ` ${input.toLowerCase()} `
    .replace(/&/g, " and ")
    .replace(/\b(front|back|full)[\s-]*(end|stack)\b/g, "$1$2")
    .replace(/\bdev[\s-]*ops\b/g, "devops")
    .replace(/\be[\s-]*commerce\b/g, "ecommerce")
    .replace(/\bsr\b\.?/g, "senior")
    .replace(/\bjr\b\.?/g, "junior")
    .replace(/\bmgr\b\.?/g, "manager")
    .replace(/\bvp\b/g, "vice president")
    .replace(/[^\p{L}\p{N}+#]+/gu, " ");
  if (similarRoles) t = t.replace(/\b(?:developers?|engineers?|programmers?|swe)\b/g, "developer");
  return t.replace(/\s+/g, " ").trim();
}

function termsRegex(terms: string[], similarRoles: boolean): RegExp | null {
  const canon = terms.map((t) => canonicalTitle(t, similarRoles)).filter(Boolean);
  if (!canon.length) return null;
  // Whole-word match: the term must not start or end in the middle of another word.
  const body = canon.map((t) => escapeRegex(t).replace(/ /g, "\\s+")).join("|");
  return new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${body})(?:$|[^\\p{L}\\p{N}])`, "u");
}

/** Nothing is listed until the user has chosen at least one country. */
export function needsSetup(rules: SearchRules): boolean {
  return rules.countries.length === 0;
}

export function matchesLocation(location: string, rules: SearchRules): boolean {
  if (rules.worldwide) return true;
  const terms = [...rules.countries.flatMap(countryTerms), ...rules.locations];
  const re = termsRegex(terms, false);
  const remote = rules.includeRemote && /\bremote\b/i.test(location);
  if (!re && !rules.includeRemote) return true; // no location rule set: nothing to filter on
  return remote || (re ? re.test(canonicalTitle(location, false)) : false);
}

export function matchesTitle(title: string, rules: SearchRules): boolean {
  const canon = canonicalTitle(title, rules.similarRoles);
  const exclude = termsRegex(rules.excludeWords, rules.similarRoles);
  if (exclude && exclude.test(canon)) return false;
  const include = termsRegex(rules.titles, rules.similarRoles);
  return include ? include.test(canon) : true;
}

/** Worldwide mode never goes back further than 14 days. */
export function effectiveMaxAgeDays(rules: SearchRules): number {
  return rules.worldwide ? Math.min(rules.maxAgeDays, WORLDWIDE_MAX_AGE_DAYS) : rules.maxAgeDays;
}

export function isRecentFor(postedAt: string | null, rules: SearchRules, now = Date.now()): boolean {
  if (!postedAt) return true;
  const posted = Date.parse(postedAt);
  if (!Number.isFinite(posted)) return true;
  return posted >= now - effectiveMaxAgeDays(rules) * 86_400_000;
}

/** Plain-language headline, e.g. "Every open Manager / Director vacancy in Abu Dhabi, London." */
export function describeRules(rules: SearchRules): { headline: string; sub: string } {
  if (needsSetup(rules)) {
    return {
      headline: "Find the right jobs. Apply with a CV made for each one.",
      sub: "Choose your countries and job titles, and we list only the jobs that match.",
    };
  }
  const seen = new Set<string>();
  const places = [...rules.countries, ...rules.locations].filter((p) => !seen.has(p.toLowerCase()) && seen.add(p.toLowerCase()));
  const where = rules.worldwide ? "the world" : places.length ? places.join(", ") : rules.includeRemote ? "remote" : "anywhere";
  const what = rules.titles.length ? rules.titles.slice(0, 3).join(" / ") : "open";
  return {
    headline: `Every ${what} vacancy in ${where}. Tailored CVs for all of them.`,
    sub: `Searches your chosen employers, highlights recommended roles from the past ${effectiveMaxAgeDays(rules)} days, and tailors a CV + cover letter for any role.`,
  };
}
