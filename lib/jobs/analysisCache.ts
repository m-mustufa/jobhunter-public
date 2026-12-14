import { MAX_SAVED_ANALYSES, SavedTailoredAnalysis, TAILORED_ANALYSIS_CACHE_VERSION, TailoredAnalysisCache } from "@/lib/jobs/types";
import { TAILORED_ANALYSES_KEY, loadJSON, saveJSON } from "@/lib/persist";
import { Analysis, Job, Profile } from "@/lib/types";

export function createAnalysisSignature(value: unknown): string {
  return JSON.stringify(value);
}

export function getProfileAnalysisSignature(profile: Profile): string {
  return createAnalysisSignature({
    name: profile.name,
    title: profile.title,
    location: profile.location,
    summary: profile.summary,
    skills: profile.skills,
    experience: profile.experience,
    education: profile.education,
    certifications: profile.certifications,
    languages: profile.languages,
  });
}

export function getJobAnalysisSignature(job: Job): string {
  return createAnalysisSignature({
    id: job.id,
    title: job.title,
    company: job.company,
    location: job.location,
    // List responses leave `description` empty and carry a hash instead; this
    // keeps the signature the same whether or not the text has been loaded.
    description: job.descriptionHash ? `#${job.descriptionHash}` : job.description,
  });
}

export function isUsableSavedAnalysis(value: unknown): value is SavedTailoredAnalysis {
  const saved = value as SavedTailoredAnalysis | undefined;
  const analysis = saved?.analysis;
  return Boolean(
    saved &&
      typeof saved.jobSignature === "string" &&
      Number.isFinite(saved.tailoredAt) &&
      analysis &&
      Number.isFinite(analysis.score) &&
      typeof analysis.tier === "string" &&
      typeof analysis.tierLabel === "string" &&
      typeof analysis.verdict === "string" &&
      Array.isArray(analysis.reasons) &&
      typeof analysis.tailoredCV?.summary === "string" &&
      Array.isArray(analysis.tailoredCV?.skills) &&
      Array.isArray(analysis.tailoredCV?.experience) &&
      Array.isArray(analysis.tailoredCV?.education) &&
      typeof analysis.coverLetter === "string" &&
      Array.isArray(analysis.auditTrail)
  );
}

export function getSavedAnalysisCache(): TailoredAnalysisCache | null {
  const saved = loadJSON<unknown>(TAILORED_ANALYSES_KEY, null);
  if (!saved || typeof saved !== "object") return null;

  const cache = saved as TailoredAnalysisCache;
  if (
    cache.version !== TAILORED_ANALYSIS_CACHE_VERSION ||
    typeof cache.profileSignature !== "string" ||
    !cache.entries ||
    typeof cache.entries !== "object" ||
    Array.isArray(cache.entries)
  ) {
    return null;
  }
  return cache;
}

export function saveTailoredAnalysis(
  job: Job,
  profile: Profile,
  analysis: Analysis,
  tailoredAt: number
) {
  const profileSignature = getProfileAnalysisSignature(profile);
  const savedCache = getSavedAnalysisCache();
  const existingEntries =
    savedCache?.profileSignature === profileSignature ? savedCache.entries : {};
  const nextEntries: Record<string, SavedTailoredAnalysis> = {
    ...existingEntries,
    [job.id]: {
      jobSignature: getJobAnalysisSignature(job),
      analysis,
      tailoredAt,
    },
  };
  const recentEntries = Object.entries(nextEntries)
    .filter((entry): entry is [string, SavedTailoredAnalysis] =>
      isUsableSavedAnalysis(entry[1])
    )
    .sort(([, a], [, b]) => b.tailoredAt - a.tailoredAt)
    .slice(0, MAX_SAVED_ANALYSES);
  saveJSON(TAILORED_ANALYSES_KEY, {
    version: TAILORED_ANALYSIS_CACHE_VERSION,
    profileSignature,
    entries: Object.fromEntries(recentEntries),
  } satisfies TailoredAnalysisCache);
}
