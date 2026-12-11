import { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { migrate } from "@/lib/db/migrate";
import type { Db } from "@/lib/db/types";
import { checkRate, LIMITS, pruneRateLimits } from "@/lib/rateLimit";

let db: Db;
beforeAll(async () => {
  const pg = new PGlite();
  db = { query: async (t, p) => (await pg.query(t, p as unknown[])).rows as never };
  await migrate(db);
});
beforeEach(async () => {
  await db.query("DELETE FROM rate_limits");
});

describe("checkRate", () => {
  const t0 = Date.parse("2026-12-11T10:10:00Z");

  it("allows up to the limit, then blocks with a retry time", async () => {
    const { limit } = LIMITS.parseResume;
    for (let i = 1; i <= limit; i++) {
      const r = await checkRate(db, "u1", "parseResume", t0);
      expect(r.allowed).toBe(true);
      expect(r.remaining).toBe(limit - i);
    }
    const over = await checkRate(db, "u1", "parseResume", t0);
    expect(over.allowed).toBe(false);
    expect(over.retryAfterSec).toBe(50 * 60);
  });

  it("counts each user and each action separately", async () => {
    for (let i = 0; i < LIMITS.parseResume.limit; i++) await checkRate(db, "u1", "parseResume", t0);
    expect((await checkRate(db, "u2", "parseResume", t0)).allowed).toBe(true);
    expect((await checkRate(db, "u1", "analyze", t0)).allowed).toBe(true);
  });

  it("starts fresh in the next window", async () => {
    for (let i = 0; i < LIMITS.parseResume.limit + 3; i++) await checkRate(db, "u1", "parseResume", t0);
    expect((await checkRate(db, "u1", "parseResume", t0 + 3600_000)).allowed).toBe(true);
  });

  it("counts correctly under concurrent calls", async () => {
    const results = await Promise.all(Array.from({ length: 15 }, () => checkRate(db, "u9", "parseResume", t0)));
    expect(results.filter((r) => r.allowed)).toHaveLength(LIMITS.parseResume.limit);
  });

  it("prunes old windows only", async () => {
    await checkRate(db, "u1", "analyze", t0 - 3 * 86_400_000);
    await checkRate(db, "u1", "analyze", t0);
    await pruneRateLimits(db, t0);
    expect(await db.query("SELECT 1 FROM rate_limits")).toHaveLength(1);
  });
});
