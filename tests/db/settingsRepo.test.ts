import { randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, maskSecret } from "@/lib/crypto/secretBox";
import { migrate } from "@/lib/db/migrate";
import type { Db } from "@/lib/db/types";
import {
  addEmployer, deleteAllUserData, getClaudeKey, getSettings, listEmployers,
  removeEmployer, saveSettings, ValidationError,
} from "@/lib/settings/repo";

let db: Db;
const KEY = "sk-ant-api03-ABCDEFGHIJKLMNOP1234";

beforeAll(async () => {
  process.env.SETTINGS_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  const pg = new PGlite();
  db = { query: async (t, p) => (await pg.query(t, p as unknown[])).rows as never };
  await migrate(db);
});
beforeEach(async () => {
  await db.query("DELETE FROM users");
});

describe("migrate", () => {
  it("is idempotent", async () => {
    expect(await migrate(db)).toEqual([]);
  });
});

describe("secretBox", () => {
  it("round-trips and rejects tampering or a wrong key", () => {
    const k = randomBytes(32).toString("base64");
    const t = encryptSecret("hello", k);
    expect(t).not.toContain("hello");
    expect(decryptSecret(t, k)).toBe("hello");
    expect(() => decryptSecret(t.slice(0, -2) + "AA", k)).toThrow();
    expect(() => decryptSecret(t, randomBytes(32).toString("base64"))).toThrow();
    expect(() => encryptSecret("x", "short")).toThrow();
    expect(maskSecret(KEY)).toBe("sk-…1234");
  });
});

describe("settings", () => {
  it("creates defaults and saves partial updates", async () => {
    const s = await saveSettings(db, "u1", { profile: { name: "Jane" }, linkedinEnabled: true });
    expect(s.profile).toEqual({ name: "Jane" });
    expect(s.linkedinEnabled).toBe(true);
    const s2 = await saveSettings(db, "u1", { preferences: { remote: true } });
    expect(s2.profile).toEqual({ name: "Jane" });
  });

  it("stores the Claude key encrypted and only returns a masked value", async () => {
    const s = await saveSettings(db, "u1", { claudeKey: KEY, claudeModel: "claude-sonnet-5-5" });
    expect(s.claudeKeyMasked).toBe("sk-…1234");
    expect(JSON.stringify(s)).not.toContain(KEY);
    const [raw] = await db.query<{ claude_key_enc: string }>("SELECT claude_key_enc FROM user_settings WHERE user_id='u1'");
    expect(raw.claude_key_enc).not.toContain(KEY);
    expect(await getClaudeKey(db, "u1")).toBe(KEY);
    // omitted key is kept; null removes it
    await saveSettings(db, "u1", { linkedinEnabled: false });
    expect(await getClaudeKey(db, "u1")).toBe(KEY);
    await saveSettings(db, "u1", { claudeKey: null });
    expect(await getClaudeKey(db, "u1")).toBeNull();
  });

  it("rejects bad keys and oversized or non-object JSON", async () => {
    await expect(saveSettings(db, "u1", { claudeKey: "nope" })).rejects.toBeInstanceOf(ValidationError);
    await expect(saveSettings(db, "u1", { profile: [] as never })).rejects.toBeInstanceOf(ValidationError);
    await expect(saveSettings(db, "u1", { preferences: { x: "a".repeat(60_000) } })).rejects.toBeInstanceOf(ValidationError);
    // the profile (which can hold a photo) gets a larger allowance
    await expect(saveSettings(db, "u1", { profile: { x: "a".repeat(100_000) } })).resolves.toBeTruthy();
    await expect(saveSettings(db, "u1", { profile: { x: "a".repeat(700_000) } })).rejects.toBeInstanceOf(ValidationError);
  });
});

describe("tenant isolation", () => {
  it("user B never sees or changes user A's data", async () => {
    await saveSettings(db, "A", { profile: { name: "Alice" }, claudeKey: KEY });
    await saveSettings(db, "B", { profile: { name: "Bob" } });
    const e = await addEmployer(db, "A", { name: "Acme", platform: "lever" });

    expect((await getSettings(db, "B")).profile).toEqual({ name: "Bob" });
    expect((await getSettings(db, "B")).claudeKeyMasked).toBeNull();
    expect(await getClaudeKey(db, "B")).toBeNull();
    expect(await listEmployers(db, "B")).toEqual([]);
    expect(await removeEmployer(db, "B", e.id)).toBe(false);
    expect(await listEmployers(db, "A")).toHaveLength(1);
  });

  it("deleting a user erases only their rows", async () => {
    await saveSettings(db, "A", { claudeKey: KEY });
    await addEmployer(db, "A", { name: "Acme", platform: "lever" });
    await saveSettings(db, "B", { profile: { name: "Bob" } });
    await deleteAllUserData(db, "A");
    expect(await db.query("SELECT 1 FROM user_settings WHERE user_id='A'")).toEqual([]);
    expect(await db.query("SELECT 1 FROM user_employers WHERE user_id='A'")).toEqual([]);
    expect((await getSettings(db, "B")).profile).toEqual({ name: "Bob" });
  });
});

describe("employers", () => {
  it("upserts by platform+name and validates input", async () => {
    await addEmployer(db, "A", { name: "Acme", platform: "lever", config: { slug: "a" } });
    await addEmployer(db, "A", { name: "Acme", platform: "lever", config: { slug: "b" } });
    const list = await listEmployers(db, "A");
    expect(list).toHaveLength(1);
    expect(list[0].config).toEqual({ slug: "b" });
    await expect(addEmployer(db, "A", { name: " ", platform: "lever" })).rejects.toBeInstanceOf(ValidationError);
  });
});

describe("employer limit", () => {
  it("stops at the limit but still lets an existing employer be updated", async () => {
    for (let i = 0; i < 200; i++) await addEmployer(db, "L", { name: `E${i}`, platform: "lever", config: { slug: `s${i}` } });
    await expect(addEmployer(db, "L", { name: "One too many", platform: "lever" })).rejects.toBeInstanceOf(ValidationError);
    const again = await addEmployer(db, "L", { name: "E5", platform: "lever", config: { slug: "changed" } });
    expect(again.config).toEqual({ slug: "changed" });
    expect(await listEmployers(db, "L")).toHaveLength(200);
  }, 60_000);
});
