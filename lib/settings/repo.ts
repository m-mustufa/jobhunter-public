import { decryptSecret, encryptSecret } from "@/lib/crypto/secretBox";
import type { Db } from "@/lib/db/types";

// Every function takes userId and scopes ALL SQL by it. Never add a query without `user_id`.

export const LIMITS = { jsonBytes: 50_000, employers: 200, nameLen: 120 } as const;

export type SettingsView = {
  profile: Record<string, unknown>;
  searchRules: Record<string, unknown>;
  preferences: Record<string, unknown>;
  linkedinEnabled: boolean;
  claudeModel: string | null;
  /** Masked display only, e.g. "sk-…1234". The key itself is never returned. */
  claudeKeyMasked: string | null;
};

export type SettingsInput = {
  profile?: Record<string, unknown>;
  searchRules?: Record<string, unknown>;
  preferences?: Record<string, unknown>;
  linkedinEnabled?: boolean;
  claudeModel?: string | null;
  /** undefined = keep existing, null = remove, string = replace. */
  claudeKey?: string | null;
};

export class ValidationError extends Error {}

function checkJson(name: string, value: unknown) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new ValidationError(`${name} must be an object`);
  }
  if (JSON.stringify(value).length > LIMITS.jsonBytes) {
    throw new ValidationError(`${name} is too large`);
  }
}

export async function ensureUser(db: Db, userId: string): Promise<void> {
  await db.query("INSERT INTO users (id) VALUES ($1) ON CONFLICT (id) DO NOTHING", [userId]);
  await db.query("INSERT INTO user_settings (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING", [userId]);
}

type Row = {
  profile: Record<string, unknown>;
  search_rules: Record<string, unknown>;
  preferences: Record<string, unknown>;
  linkedin_enabled: boolean;
  claude_model: string | null;
  claude_key_last4: string | null;
};

export async function getSettings(db: Db, userId: string): Promise<SettingsView> {
  await ensureUser(db, userId);
  const [r] = await db.query<Row>(
    `SELECT profile, search_rules, preferences, linkedin_enabled, claude_model, claude_key_last4
       FROM user_settings WHERE user_id = $1`,
    [userId],
  );
  return {
    profile: r.profile,
    searchRules: r.search_rules,
    preferences: r.preferences,
    linkedinEnabled: r.linkedin_enabled,
    claudeModel: r.claude_model,
    claudeKeyMasked: r.claude_key_last4 ? `sk-…${r.claude_key_last4}` : null,
  };
}

export async function saveSettings(db: Db, userId: string, input: SettingsInput): Promise<SettingsView> {
  await ensureUser(db, userId);
  for (const k of ["profile", "searchRules", "preferences"] as const) {
    if (input[k] !== undefined) checkJson(k, input[k]);
  }
  if (input.claudeModel != null && (typeof input.claudeModel !== "string" || input.claudeModel.length > 100)) {
    throw new ValidationError("claudeModel is invalid");
  }
  const sets: string[] = [];
  const params: unknown[] = [userId];
  const add = (col: string, val: unknown) => {
    params.push(val);
    sets.push(`${col} = $${params.length}`);
  };
  if (input.profile !== undefined) add("profile", JSON.stringify(input.profile));
  if (input.searchRules !== undefined) add("search_rules", JSON.stringify(input.searchRules));
  if (input.preferences !== undefined) add("preferences", JSON.stringify(input.preferences));
  if (input.linkedinEnabled !== undefined) add("linkedin_enabled", Boolean(input.linkedinEnabled));
  if (input.claudeModel !== undefined) add("claude_model", input.claudeModel);
  if (input.claudeKey !== undefined) {
    if (input.claudeKey === null) {
      add("claude_key_enc", null);
      add("claude_key_last4", null);
    } else {
      const key = input.claudeKey.trim();
      if (!/^sk-ant-[\w-]{10,300}$/.test(key)) throw new ValidationError("That does not look like a Claude API key");
      add("claude_key_enc", encryptSecret(key));
      add("claude_key_last4", key.slice(-4));
    }
  }
  if (sets.length) {
    await db.query(`UPDATE user_settings SET ${sets.join(", ")}, updated_at = now() WHERE user_id = $1`, params);
  }
  return getSettings(db, userId);
}

/** Server-side only: decrypts the user's own key for a Claude call. Returns null when none is set. */
export async function getClaudeKey(db: Db, userId: string): Promise<string | null> {
  const [r] = await db.query<{ claude_key_enc: string | null }>(
    "SELECT claude_key_enc FROM user_settings WHERE user_id = $1",
    [userId],
  );
  return r?.claude_key_enc ? decryptSecret(r.claude_key_enc) : null;
}

export type Employer = { id: number; name: string; platform: string; config: Record<string, unknown>; enabled: boolean };

export async function listEmployers(db: Db, userId: string): Promise<Employer[]> {
  return db.query<Employer>(
    "SELECT id, name, platform, config, enabled FROM user_employers WHERE user_id = $1 ORDER BY name",
    [userId],
  );
}

export async function addEmployer(
  db: Db,
  userId: string,
  e: { name: string; platform: string; config?: Record<string, unknown> },
): Promise<Employer> {
  await ensureUser(db, userId);
  const name = e.name?.trim();
  const platform = e.platform?.trim();
  if (!name || name.length > LIMITS.nameLen || !platform || platform.length > 40) {
    throw new ValidationError("Employer name or platform is invalid");
  }
  checkJson("config", e.config ?? {});
  const [{ count }] = await db.query<{ count: string }>(
    "SELECT count(*) FROM user_employers WHERE user_id = $1",
    [userId],
  );
  if (Number(count) >= LIMITS.employers) throw new ValidationError("Employer limit reached");
  const [row] = await db.query<Employer>(
    `INSERT INTO user_employers (user_id, name, platform, config) VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id, platform, name) DO UPDATE SET config = EXCLUDED.config
     RETURNING id, name, platform, config, enabled`,
    [userId, name, platform, JSON.stringify(e.config ?? {})],
  );
  return row;
}

export async function removeEmployer(db: Db, userId: string, id: number): Promise<boolean> {
  const rows = await db.query("DELETE FROM user_employers WHERE id = $1 AND user_id = $2 RETURNING id", [id, userId]);
  return rows.length > 0;
}

/** Right to erasure: cascades to settings and employers. */
export async function deleteAllUserData(db: Db, userId: string): Promise<void> {
  await db.query("DELETE FROM users WHERE id = $1", [userId]);
}
