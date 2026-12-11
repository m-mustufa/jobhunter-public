/** Minimal query surface so production (Neon) and tests (PGlite) share one repository layer. */
export interface Db {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
}
