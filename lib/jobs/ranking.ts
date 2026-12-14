import { getJobRecommendation } from "@/lib/jobRecommendation";
import { getJobAnalysisSignature, getProfileAnalysisSignature, getSavedAnalysisCache, isUsableSavedAnalysis } from "@/lib/jobs/analysisCache";
import { BatchItem, Job, Profile } from "@/lib/types";

// A listing proven to be inside the 30-day window leads; undated ones stay visible but cannot
// outrank a dated current one.
export const CURRENT_LISTING_WINDOW_MS = 30 * 86_400_000;

export function freshnessRank(postedAt: string | null, now: number): number {
  const timestamp = postedTimestamp(postedAt, now);
  if (timestamp === 0) return 1;
  return timestamp >= now - CURRENT_LISTING_WINDOW_MS ? 2 : 0;
}

// No automatic AI scoring — every job starts unanalyzed until the user
// explicitly clicks "Tailor CV for this job". The lightweight Recommended
// marker is calculated separately and locally from the saved profile.
export function toBatchItems(jobs: Job[], profile: Profile): BatchItem[] {
  const profileSignature = getProfileAnalysisSignature(profile);
  const savedCache = getSavedAnalysisCache();
  const savedAnalyses =
    savedCache?.profileSignature === profileSignature ? savedCache.entries : {};

  const items = jobs.map((job) => {
    const saved = savedAnalyses[job.id];
    if (
      isUsableSavedAnalysis(saved) &&
      saved.jobSignature === getJobAnalysisSignature(job)
    ) {
      return {
        job,
        analysis: saved.analysis,
        tailoredAt: saved.tailoredAt,
        status: "done" as const,
      };
    }
    return { job, status: "pending" as const };
  });

  return rankBatchItems(items, profile);
}

export function postedTimestamp(value: string | null, now: number): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  if (Number.isFinite(parsed)) return parsed;

  const normalized = value.trim().toLowerCase();
  if (normalized === "just now" || normalized === "today") return now;
  if (normalized === "yesterday") return now - 86_400_000;

  const relative = normalized.match(
    /(\d+)\s+(minute|hour|day|week|month|year)s?\s+ago/
  );
  if (!relative) return 0;
  const unitMs: Record<string, number> = {
    minute: 60_000,
    hour: 3_600_000,
    day: 86_400_000,
    week: 604_800_000,
    month: 2_592_000_000,
    year: 31_536_000_000,
  };
  return now - Number(relative[1]) * unitMs[relative[2]];
}

export function rankBatchItems(
  items: BatchItem[],
  profile: Profile,
  cachedRecommendations?: Map<string, ReturnType<typeof getJobRecommendation>>
): BatchItem[] {
  const recommendations =
    cachedRecommendations ||
    new Map(
      items.map((item) => [item.job.id, getJobRecommendation(profile, item.job)] as const)
    );
  const now = Date.now();

  // Each job's freshness and date are worked out once, not on every comparison.
  const keyed = items.map((item) => ({
    item,
    freshness: freshnessRank(item.job.postedAt, now),
    posted: postedTimestamp(item.job.postedAt, now),
  }));

  return keyed
    .sort((a, b) => {
      const freshnessDifference = b.freshness - a.freshness;
      if (freshnessDifference) return freshnessDifference;

      const recommendationA = recommendations.get(a.item.job.id);
      const recommendationB = recommendations.get(b.item.job.id);
      const recommendedDifference =
        Number(recommendationB?.recommended === true) -
        Number(recommendationA?.recommended === true);
      if (recommendedDifference) return recommendedDifference;

      const recommendationScoreDifference =
        (recommendationB?.score || 0) - (recommendationA?.score || 0);
      if (recommendationScoreDifference) return recommendationScoreDifference;

      const recencyDifference = b.posted - a.posted;
      if (recencyDifference) return recencyDifference;

      return (
        a.item.job.company.localeCompare(b.item.job.company) ||
        a.item.job.title.localeCompare(b.item.job.title) ||
        a.item.job.id.localeCompare(b.item.job.id)
      );
    })
    .map((entry) => entry.item);
}

// Pure reverse-chronological order, bypassing the curated employer-tier/
// recommendation ranking above. Undated listings (no parseable postedAt)
// always sink to the bottom instead of sorting as if posted in 1970.
export function sortItemsByPostedDate(items: BatchItem[]): BatchItem[] {
  const now = Date.now();
  return [...items].sort((a, b) => {
    const aTime = postedTimestamp(a.job.postedAt, now);
    const bTime = postedTimestamp(b.job.postedAt, now);
    if (aTime === 0 || bTime === 0) {
      if (aTime === bTime) return 0;
      return aTime === 0 ? 1 : -1;
    }
    return bTime - aTime;
  });
}
