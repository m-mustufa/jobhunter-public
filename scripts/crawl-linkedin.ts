// Reads LinkedIn's public job search for every user who turned LinkedIn on, and saves the postings
// to the shared table. Run by .github/workflows/crawl-linkedin.yml (not from Vercel, whose servers
// LinkedIn blocks quickly). It never prints the database address or any key.
//
//   NODE_OPTIONS=--conditions=react-server DATABASE_URL=... npx tsx scripts/crawl-linkedin.ts
import { getReadyDb } from "@/lib/db/ready";
import { crawlLinkedInDue } from "@/lib/crawl/service";
import { ADAPTERS } from "@/lib/freeJobs/adapters";

const COOLDOWN_MS = 5 * 60 * 60_000; // each search at most every 5 hours
const LIMIT = 12; // searches per run, oldest first, so every search gets its turn
const BUDGET_MS = 8 * 60_000;

async function main() {
  if (!process.env.DATABASE_URL) {
    console.log("DATABASE_URL is not set; nothing to do.");
    return;
  }
  const { outcomes, skipped } = await crawlLinkedInDue(await getReadyDb(), ADAPTERS, AbortSignal.timeout(BUDGET_MS), {
    cooldownMs: COOLDOWN_MS,
    limit: LIMIT,
  });
  const failed = outcomes.filter((o) => !o.ok);
  const postings = outcomes.reduce((n, o) => n + o.count, 0);
  console.log(`LinkedIn: ${outcomes.length} searches read, ${failed.length} failed, ${skipped} not due yet, ${postings} postings seen.`);
  // A block is expected now and then. Report it, but do not fail the run (a failed run emails the owner).
  for (const f of failed) console.log(`::warning::LinkedIn search ${f.key} failed: ${f.error ?? "unknown"}`);
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error("LinkedIn crawl crashed:", error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
