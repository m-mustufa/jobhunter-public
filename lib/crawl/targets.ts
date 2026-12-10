import { createHash } from "node:crypto";
import type { FreeJobSource } from "@/lib/freeJobs/types";
import type { SearchRules } from "@/lib/settings/searchRules";

// A crawl target is one career-site search that every user who follows it shares: the employer's
// platform settings plus, for big global employers, ONE location word to narrow the search at the
// source. Targets are crawled once no matter how many users need them.

export type TargetConfig = Omit<FreeJobSource, "id" | "employer"> & Record<string, unknown>;
export type CrawlTarget = { key: string; adapter: string; config: TargetConfig };

/** Adapters whose search accepts a free-text term, and which field holds it. */
const TERM_FIELD: Record<string, string> = { workday: "searchText", oracle: "keyword", eightfold: "query" };

export const MAX_TERMS_PER_EMPLOYER = 3;

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    const o = value as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${stable(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function targetKey(config: TargetConfig): string {
  return createHash("sha1").update(stable(config)).digest("hex").slice(0, 20);
}

/**
 * The crawl targets one employer needs for one user. Employers whose search can be narrowed get one
 * target per location the user follows (at most MAX_TERMS_PER_EMPLOYER); everything else has one target.
 */
export function targetsFor(employer: { platform: string; config: Record<string, unknown> }, rules: SearchRules): CrawlTarget[] {
  const base = { adapter: employer.platform, ...employer.config } as TargetConfig;
  const field = TERM_FIELD[employer.platform];
  const terms = field ? rules.locations.slice(0, MAX_TERMS_PER_EMPLOYER) : [];
  const configs = terms.length ? terms.map((t) => ({ ...base, [field]: t }) as TargetConfig) : [base];
  return configs.map((config) => ({ key: targetKey(config), adapter: employer.platform, config }));
}

/** What an adapter needs to run a target. */
export function sourceFor(target: CrawlTarget, employer: string): FreeJobSource {
  return { ...target.config, id: target.key, employer } as FreeJobSource;
}
