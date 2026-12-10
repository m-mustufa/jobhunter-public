import "server-only";
import { getDb } from "./client";
import { migrate } from "./migrate";
import { MIGRATIONS } from "./migrations";
import type { Db } from "./types";

let ready: Promise<unknown> | null = null;

/** The DB with migrations applied (once per server instance). Use this in API routes. */
export async function getReadyDb(): Promise<Db> {
  const db = getDb();
  // One cheap query tells us whether everything is already applied; only otherwise run migrate().
  ready ??= db
    .query<{ n: string }>("SELECT count(*) AS n FROM schema_migrations")
    .then((r) => (Number(r[0]?.n) >= MIGRATIONS.length ? null : migrate(db)))
    .catch(() => migrate(db)) // table missing on a brand-new database
    .catch((err) => {
    ready = null; // retry next request
    throw err;
  });
  await ready;
  return db;
}
