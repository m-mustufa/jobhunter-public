import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getReadyDb } from "@/lib/db/ready";
import { crawlAllDue } from "@/lib/crawl/service";
import { ADAPTERS } from "@/lib/freeJobs/adapters";

// Called on a schedule (see .github/workflows/sync-jobs.yml) so saved listings stay fresh while
// nobody has the app open. It sits outside the sign-in gate (middleware.ts), so it proves itself
// with a shared secret instead.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CRON_COOLDOWN_MS = 3 * 60 * 60_000; // re-read a site at most every 3 hours
const CRON_LIMIT = 60; // sites per run, oldest first, so every site gets its turn

function authorised(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(req.headers.get("authorization") || "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

async function handle(req: Request) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ error: "CRON_SECRET is not configured." }, { status: 503 });
  if (!authorised(req)) return NextResponse.json({ error: "Unauthorised." }, { status: 401 });
  const startedAt = Date.now();
  try {
    const { outcomes, skipped } = await crawlAllDue(await getReadyDb(), ADAPTERS, AbortSignal.timeout(50_000), {
      cooldownMs: CRON_COOLDOWN_MS,
      limit: CRON_LIMIT,
    });
    return NextResponse.json({
      ran: outcomes.length > 0,
      crawled: outcomes.length,
      failed: outcomes.filter((o) => !o.ok).length,
      skipped,
      durationMs: Date.now() - startedAt,
    });
  } catch (error) {
    console.error("scheduled sync failed", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "The sync failed." }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
