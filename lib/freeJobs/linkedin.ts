import "server-only";

import { load } from "cheerio";
import type { CandidateList, FreeJobAdapter, FreeJobSource, JobCandidate } from "./types";

// LinkedIn's public (signed-out) job search: the same pages a visitor sees, no account or cookies.
// LinkedIn rate-limits this quickly, so a target reads only a few pages, politely, and stops at the
// first sign of a block. It is meant to run from the scheduled crawler (scripts/crawl-linkedin.ts),
// not from a user's request: a request only reads what the crawler already saved.
const SEARCH_URL = "https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search";
const JOB_URL = "https://www.linkedin.com/jobs-guest/jobs/api/jobPosting";
const PAST_30_DAYS_SECONDS = 30 * 24 * 60 * 60;
const FETCH_TIMEOUT_MS = 10_000;
const PAGE_SIZE = 10;
export const MAX_PAGES = 3;
const PAGE_GAP_MS = 1_200;
const RETRY_AFTER_429_MS = 4_000;
const MAX_DESCRIPTION_CHARS = 18_000;

const HEADERS = {
  accept: "text/html,application/xhtml+xml",
  "accept-language": "en-US,en;q=0.9",
  "user-agent":
    process.env.LINKEDIN_CRAWLER_USER_AGENT ||
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36",
};

/** LinkedIn refused to serve us (rate limit or block). */
export class LinkedInBlockedError extends Error {
  constructor(readonly status: number) {
    super(`LinkedIn blocked the request (HTTP ${status})`);
  }
}

const clean = (value: string) => value.replace(/[​-‍﻿]/g, "").replace(/\s+/g, " ").trim();

export type LinkedInSearch = { keywords?: string; geoId?: string; location?: string };

export function searchUrl(q: LinkedInSearch, start: number): string {
  const url = new URL(SEARCH_URL);
  if (q.keywords) url.searchParams.set("keywords", q.keywords);
  // The numeric id is reliable; the text form is only a fallback for countries we have no id for.
  if (q.geoId) url.searchParams.set("geoId", q.geoId);
  else if (q.location) url.searchParams.set("location", q.location);
  url.searchParams.set("f_TPR", `r${PAST_30_DAYS_SECONDS}`);
  url.searchParams.set("sortBy", "DD");
  url.searchParams.set("start", String(start));
  return url.toString();
}

/** Job cards from one search page. Everything is kept: the user's own rules filter later. */
export function parseSearchCards(html: string): Array<JobCandidate & { company: string }> {
  const $ = load(html);
  const out: Array<JobCandidate & { company: string }> = [];
  $("li").each((_, element) => {
    const card = $(element);
    const urn = card.find("[data-entity-urn^='urn:li:jobPosting:']").attr("data-entity-urn") || "";
    const href = card.find("a.base-card__full-link").attr("href") || "";
    const id = urn.match(/jobPosting:(\d+)/i)?.[1] || href.match(/(?:-|\/)(\d+)(?:[?/#]|$)/)?.[1];
    const title = clean(card.find(".base-search-card__title").text());
    const company = clean(card.find(".base-search-card__subtitle").text());
    const location = clean(card.find(".job-search-card__location").text());
    if (!id || !title || !company) return;
    out.push({
      externalId: id,
      title,
      company,
      location,
      applyLink: `https://www.linkedin.com/jobs/view/${id}`,
      // The datetime attribute is the stable part; the visible text is "2 days ago".
      postedAt: card.find("time[datetime]").first().attr("datetime") || null,
    });
  });
  return out;
}

export function parseDescriptionHtml(html: string): string {
  const $ = load(html);
  const description = $(".description__text .show-more-less-html__markup").first();
  if (!description.length) return "";
  description.find("br").replaceWith("\n");
  description.find("li").each((_, el) => { $(el).prepend("\n- ").append("\n"); });
  description.find("p").append("\n");
  return description
    .text()
    .replace(/[​-‍﻿]/g, "")
    .split(/\r?\n/)
    .map((line) => line.replace(/[\t ]+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .slice(0, MAX_DESCRIPTION_CHARS);
}

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
  });

async function fetchHtml(url: string, signal: AbortSignal): Promise<string> {
  const response = await fetch(url, {
    cache: "no-store",
    headers: HEADERS,
    signal: AbortSignal.any([signal, AbortSignal.timeout(FETCH_TIMEOUT_MS)]),
  });
  // 429 is the rate limit; 999 is LinkedIn's own "request denied" code.
  if (response.status === 429 || response.status === 403 || response.status === 999) {
    throw new LinkedInBlockedError(response.status);
  }
  if (!response.ok) throw new Error(`LinkedIn responded ${response.status}`);
  return response.text();
}

export const linkedin: FreeJobAdapter = {
  async list(source: FreeJobSource, signal: AbortSignal): Promise<CandidateList> {
    if (source.adapter !== "linkedin") throw new Error("Not a LinkedIn source");
    const seen = new Map<string, JobCandidate>();
    for (let page = 0; page < MAX_PAGES; page += 1) {
      if (page > 0) await pause(PAGE_GAP_MS, signal);
      let html: string;
      try {
        html = await fetchHtml(searchUrl(source, page * PAGE_SIZE), signal);
      } catch (error) {
        // A single 429 is common on the very first request: wait once and retry it.
        if (error instanceof LinkedInBlockedError && error.status === 429 && page === 0) {
          await pause(RETRY_AFTER_429_MS, signal);
          html = await fetchHtml(searchUrl(source, 0), signal);
        } else if (seen.size > 0) {
          break; // keep what was read; the crawler marks the list incomplete
        } else {
          throw error;
        }
      }
      const cards = parseSearchCards(html);
      for (const card of cards) seen.set(card.externalId, card);
      if (cards.length < PAGE_SIZE) break; // the last page
    }
    // Only the newest few pages are read, so the list is never the whole site: never "complete".
    const list: CandidateList = [...seen.values()];
    list.incomplete = true;
    return list;
  },

  async hydrate(_source, candidate, signal) {
    if (!/^\d{6,}$/.test(candidate.externalId)) throw new Error("Invalid LinkedIn job id");
    const description = parseDescriptionHtml(await fetchHtml(`${JOB_URL}/${candidate.externalId}`, signal));
    if (!description) throw new Error("LinkedIn did not return a job description");
    return { description };
  },
};
