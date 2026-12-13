import { NextResponse } from "next/server";
import { requireUser, toErrorResponse } from "@/lib/auth/requireUser";
import { getReadyDb } from "@/lib/db/ready";
import { loadUserJobs, parseJobId } from "@/lib/crawl/service";
import { getJobRecommendation } from "@/lib/jobRecommendation";
import { sanitizeProfile } from "@/lib/profile";
import { getSettings } from "@/lib/settings/repo";
import { normalizeSearchRules } from "@/lib/settings/searchRules";

// The "Recommended" marker is scored here so the browser never needs the descriptions. Jobs
// whose full text has not been opened yet are scored from their title alone.
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let userId: string;
  try {
    userId = await requireUser();
  } catch (error) {
    return toErrorResponse(error);
  }
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!body?.profile || typeof body.profile !== "object") {
    return NextResponse.json({ error: "A profile is required." }, { status: 400 });
  }
  const profile = sanitizeProfile({ ...body.profile, photo: "" });
  const db = await getReadyDb();
  const settings = await getSettings(db, userId);
  const rules = normalizeSearchRules(settings.searchRules);
  const { jobs } = await loadUserJobs(db, userId, rules, { linkedin: settings.linkedinEnabled });

  const keys = [...new Set(jobs.map((j) => parseJobId(j.id)?.key).filter((k): k is string => !!k))];
  const texts = keys.length
    ? await db.query<{ target_key: string; external_id: string; description: string }>(
        "SELECT target_key, external_id, description FROM postings WHERE target_key = ANY($1::text[]) AND description IS NOT NULL",
        [keys],
      )
    : [];
  const text = new Map(texts.map((t) => [`${t.target_key}_${t.external_id}`, t.description]));

  const recommendations: Record<string, { score: number; recommended: boolean }> = {};
  for (const job of jobs) recommendations[job.id] = getJobRecommendation(profile, { ...job, description: text.get(job.id) ?? "" });
  return NextResponse.json({ recommendations });
}
