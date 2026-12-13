import { NextResponse } from "next/server";
import { requireUser, toErrorResponse } from "@/lib/auth/requireUser";
import { limitOrNull } from "@/lib/rateLimit.server";
import { getReadyDb } from "@/lib/db/ready";
import { loadUserJobs, refreshForUser } from "@/lib/crawl/service";
import { ADAPTERS } from "@/lib/freeJobs/adapters";
import { getSettings } from "@/lib/settings/repo";
import { needsSetup, normalizeSearchRules } from "@/lib/settings/searchRules";
import type { JobsResponse } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Each career site is read once for everyone who follows it; this route only reads the shared
// postings and applies the signed-in user's own rules. A site is re-read automatically when it is
// 6 hours old, or on Refresh when it is at least 5 minutes old.
const AUTO_REFRESH_AFTER_MS = 6 * 60 * 60_000;
const REQUEST_CRAWL_BUDGET_MS = 45_000;

export async function GET(req: Request) {
  let userId: string;
  try {
    userId = await requireUser();
  } catch (error) {
    return toErrorResponse(error);
  }
  const { searchParams } = new URL(req.url);
  const keyword = (searchParams.get("keyword") || "").trim().toLowerCase();
  const forceRefresh = searchParams.get("refresh") === "1";
  if (forceRefresh) {
    const limited = await limitOrNull(userId, "refresh");
    if (limited) return limited;
  }

  const linkedinOnly = searchParams.get("source") === "linkedin";

  try {
    const db = await getReadyDb();
    const settings = await getSettings(db, userId);
    const rules = normalizeSearchRules(settings.searchRules);
    if (needsSetup(rules)) {
      const res: JobsResponse = { jobs: [], sample: false, needsSetup: true, note: "Choose your countries to start." };
      return NextResponse.json(res);
    }
    if (linkedinOnly) {
      // LinkedIn is read by the scheduled crawler, never during a request: this only shows what it saved.
      if (!settings.linkedinEnabled) {
        const res: JobsResponse = { jobs: [], sample: false, note: "Turn on LinkedIn in Settings to see LinkedIn jobs." };
        return NextResponse.json(res);
      }
      const saved = await loadUserJobs(db, userId, rules, { linkedin: true });
      const jobs = saved.jobs.filter(
        (job) => job.source === "LinkedIn" && (!keyword || `${job.title} ${job.company}`.toLowerCase().includes(keyword)),
      );
      const res: JobsResponse = {
        jobs,
        sample: false,
        note: jobs.length
          ? `Showing ${jobs.length} saved LinkedIn jobs that match your rules. LinkedIn is read every few hours.`
          : "No LinkedIn jobs saved yet. LinkedIn is read every few hours, so check back soon.",
        ...(saved.lastCrawledAt ? { providerSyncedAt: saved.lastCrawledAt } : {}),
      };
      return NextResponse.json(res);
    }
    const refreshed = await refreshForUser(
      db, userId, rules, ADAPTERS, AbortSignal.timeout(REQUEST_CRAWL_BUDGET_MS),
      forceRefresh ? undefined : AUTO_REFRESH_AFTER_MS,
    );
    const result = await loadUserJobs(db, userId, rules, { linkedin: settings.linkedinEnabled });
    const jobs = keyword
      ? result.jobs.filter((job) => `${job.title} ${job.company}`.toLowerCase().includes(keyword))
      : result.jobs;

    const notes: string[] = [];
    if (!result.followedCount) {
      notes.push("Add employers in Settings to start searching.");
    } else {
      const ok = refreshed.outcomes.filter((o) => o.ok).length;
      if (refreshed.outcomes.length) {
        notes.push(`Checked ${ok} of ${refreshed.outcomes.length} career sites (${refreshed.outcomes.reduce((n, o) => n + o.count, 0)} postings read). ${jobs.length} match your rules.`);
      } else if (forceRefresh) {
        notes.push(`These sites were read moments ago. ${jobs.length} listings match your rules.`);
      } else {
        notes.push(`Showing ${jobs.length} saved listings that match your rules.`);
      }
      if (result.failed.length) notes.push(`Could not reach: ${result.failed.join(", ")}. Their saved listings were kept.`);
      if (refreshed.outcomes.some((o) => o.incomplete)) notes.push("Some sites have more jobs than we could read in one pass.");
      if (keyword && jobs.length === 0) notes.push("No listings matched the current keyword.");
      if (settings.linkedinEnabled) notes.push("LinkedIn jobs are refreshed every few hours.");
    }
    const res: JobsResponse = {
      jobs,
      sample: false,
      note: notes.join(" "),
      ...(result.lastCrawledAt ? { providerSyncedAt: result.lastCrawledAt } : {}),
    };
    return NextResponse.json(res);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Career sites could not be reached";
    console.error("jobs request failed", error);
    const res: JobsResponse = { jobs: [], sample: false, error: message, note: `Jobs could not be loaded (${message}).` };
    return NextResponse.json(res, { status: 502 });
  }
}
