import "server-only";
import { neon } from "@neondatabase/serverless";
import type { Db } from "./types";

let cached: Db | null = null;

/** Production DB (Neon). Tests build their own Db from PGlite instead. */
export function getDb(): Db {
  if (cached) return cached;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const sql = neon(url);
  cached = {
    async query<T = Record<string, unknown>>(text: string, params: unknown[] = []) {
      return (await sql.query(text, params)) as T[];
    },
  };
  return cached;
}
