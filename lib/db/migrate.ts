import { MIGRATIONS } from "./migrations";
import type { Db } from "./types";

/** Applies pending migrations in order; safe to call repeatedly. Returns ids applied now. */
export async function migrate(db: Db): Promise<string[]> {
  await db.query(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
       id text PRIMARY KEY,
       applied_at timestamptz NOT NULL DEFAULT now()
     )`,
  );
  const done = new Set(
    (await db.query<{ id: string }>("SELECT id FROM schema_migrations")).map((r) => r.id),
  );
  const applied: string[] = [];
  for (const m of MIGRATIONS) {
    if (done.has(m.id)) continue;
    // Statements are split so drivers that accept one statement per call still work.
    for (const stmt of m.sql.split(";").map((s) => s.trim()).filter(Boolean)) {
      await db.query(stmt);
    }
    await db.query("INSERT INTO schema_migrations (id) VALUES ($1)", [m.id]);
    applied.push(m.id);
  }
  return applied;
}
