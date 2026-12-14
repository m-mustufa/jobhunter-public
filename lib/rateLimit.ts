import type { Db } from "@/lib/db/types";

// Fixed-window counters in Postgres, so the limit holds across every serverless instance.
// One statement (one round trip) per check. Use it on anything that costs money or hits other sites.

export const LIMITS = {
  analyze: { limit: 30, windowSec: 3600 }, // CV tailoring (Claude)
  parseResume: { limit: 10, windowSec: 3600 },
  refresh: { limit: 40, windowSec: 3600 }, // crawling career sites
  description: { limit: 300, windowSec: 3600 },
  settingsWrite: { limit: 120, windowSec: 3600 },
  employerAdd: { limit: 60, windowSec: 3600 },
  promptTools: { limit: 200, windowSec: 3600 }, // free prompt build / reply import (no Claude call, but CPU)
} as const;
export type LimitName = keyof typeof LIMITS;

export type RateResult = { allowed: boolean; remaining: number; retryAfterSec: number };

export async function checkRate(db: Db, userId: string, name: LimitName, now = Date.now()): Promise<RateResult> {
  const { limit, windowSec } = LIMITS[name];
  const windowMs = windowSec * 1000;
  const start = new Date(Math.floor(now / windowMs) * windowMs);
  const [row] = await db.query<{ count: number }>(
    `INSERT INTO rate_limits (key, window_start, count) VALUES ($1, $2, 1)
     ON CONFLICT (key, window_start) DO UPDATE SET count = rate_limits.count + 1
     RETURNING count`,
    [`${name}:${userId}`, start.toISOString()],
  );
  const used = Number(row.count);
  return {
    allowed: used <= limit,
    remaining: Math.max(0, limit - used),
    retryAfterSec: Math.max(1, Math.ceil((start.getTime() + windowMs - now) / 1000)),
  };
}

/** Housekeeping: windows older than a day are never read again. */
export async function pruneRateLimits(db: Db, now = Date.now()): Promise<void> {
  await db.query("DELETE FROM rate_limits WHERE window_start < $1", [new Date(now - 86_400_000).toISOString()]);
}
