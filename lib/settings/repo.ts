import { decryptSecret, encryptSecret } from "@/lib/crypto/secretBox";
import type { Db } from "@/lib/db/types";

// Every function takes userId and scopes ALL SQL by it. Never add a query without `user_id`.
//
// Round trips to the database dominate latency, so each function uses as few statements as it
// can (one where possible). A data-modifying CTE creates the user row and the row that
// references it in the same statement.
const ENSURE_USER_CTE = "WITH u AS (INSERT INTO users (id) VALUES ($1) ON CONFLICT (id) DO NOTHING)";

export const LIMITS = { jsonBytes: 50_000, profileBytes: 600_000, employers: 200, nameLen: 120 } as const;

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

function checkJson(name: string, value: unknown, max: number = LIMITS.jsonBytes) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new ValidationError(`${name} must be an object`);
  }
  if (JSON.stringify(value).length > max) {
    throw new ValidationError(`${name} is too large`);
  }
}

type Row = {
  profile: Record<string, unknown>;
  search_rules: Record<string, unknown>;
  preferences: Record<string, unknown>;
  linkedin_enabled: boolean;
  claude_model: string | null;
  claude_key_last4: string | null;
};

function toView(r: Row | undefined): SettingsView {
  return {
    profile: r?.profile ?? {},
    searchRules: r?.search_rules ?? {},
    preferences: r?.preferences ?? {},
    linkedinEnabled: r?.linkedin_enabled ?? false,
    claudeModel: r?.claude_model ?? null,
    claudeKeyMasked: r?.claude_key_last4 ? `sk-…${r.claude_key_last4}` : null,
  };
}

const SETTINGS_COLUMNS = "profile, search_rules, preferences, linkedin_enabled, claude_model, claude_key_last4";

/** Read-only: a user who has never saved anything simply gets the defaults. One round trip. */
export async function getSettings(db: Db, userId: string): Promise<SettingsView> {
  const [r] = await db.query<Row>(`SELECT ${SETTINGS_COLUMNS} FROM user_settings WHERE user_id = $1`, [userId]);
  return toView(r);
}

export async function saveSettings(db: Db, userId: string, input: SettingsInput): Promise<SettingsView> {
  // The profile can carry a photo, so it gets a larger allowance than the small rule objects.
  if (input.profile !== undefined) checkJson("profile", input.profile, LIMITS.profileBytes);
  for (const k of ["searchRules", "preferences"] as const) {
    if (input[k] !== undefined) checkJson(k, input[k]);
  }
  if (input.claudeModel != null && (typeof input.claudeModel !== "string" || input.claudeModel.length > 100)) {
    throw new ValidationError("claudeModel is invalid");
  }
  const cols: string[] = [];
  const vals: unknown[] = [];
  const set = (col: string, val: unknown) => {
    cols.push(col);
    vals.push(val);
  };
  if (input.profile !== undefined) set("profile", JSON.stringify(input.profile));
  if (input.searchRules !== undefined) set("search_rules", JSON.stringify(input.searchRules));
  if (input.preferences !== undefined) set("preferences", JSON.stringify(input.preferences));
  if (input.linkedinEnabled !== undefined) set("linkedin_enabled", Boolean(input.linkedinEnabled));
  if (input.claudeModel !== undefined) set("claude_model", input.claudeModel);
  if (input.claudeKey !== undefined) {
    if (input.claudeKey === null) {
      set("claude_key_enc", null);
      set("claude_key_last4", null);
    } else {
      const key = input.claudeKey.trim();
      if (!/^sk-ant-[\w-]{10,300}$/.test(key)) throw new ValidationError("That does not look like a Claude API key");
      set("claude_key_enc", encryptSecret(key));
      set("claude_key_last4", key.slice(-4));
    }
  }
  const insertCols = ["user_id", ...cols].join(", ");
  const placeholders = ["$1", ...cols.map((_, i) => `$${i + 2}`)].join(", ");
  const updates = [...cols.map((c) => `${c} = EXCLUDED.${c}`), "updated_at = now()"].join(", ");
  const [r] = await db.query<Row>(
    `${ENSURE_USER_CTE}
     INSERT INTO user_settings (${insertCols}) VALUES (${placeholders})
     ON CONFLICT (user_id) DO UPDATE SET ${updates}
     RETURNING ${SETTINGS_COLUMNS}`,
    [userId, ...vals],
  );
  return toView(r);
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
  const name = e.name?.trim();
  const platform = e.platform?.trim();
  if (!name || name.length > LIMITS.nameLen || !platform || platform.length > 40) {
    throw new ValidationError("Employer name or platform is invalid");
  }
  checkJson("config", e.config ?? {});
  // The limit is checked inside the statement that inserts, so it cannot be raced past.
  const [row] = await db.query<Employer>(
    `${ENSURE_USER_CTE}
     INSERT INTO user_employers (user_id, name, platform, config)
     SELECT $1, $2, $3, $4::jsonb
     WHERE (SELECT count(*) FROM user_employers WHERE user_id = $1) < $5
        OR EXISTS (SELECT 1 FROM user_employers WHERE user_id = $1 AND platform = $3 AND name = $2)
     ON CONFLICT (user_id, platform, name) DO UPDATE SET config = EXCLUDED.config
     RETURNING id, name, platform, config, enabled`,
    [userId, name, platform, JSON.stringify(e.config ?? {}), LIMITS.employers],
  );
  if (!row) throw new ValidationError("Employer limit reached");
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
