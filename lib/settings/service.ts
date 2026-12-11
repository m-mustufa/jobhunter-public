import { detectSource } from "@/lib/freeJobs/detectSource";
import type { Db } from "@/lib/db/types";
import { CLAUDE_MODELS } from "./models";
import { normalizeSearchRules, type SearchRules } from "./searchRules";
import {
  addEmployer, deleteAllUserData, getSettings, listEmployers, removeEmployer, saveSettings,
  ValidationError, type Employer,
} from "./repo";

export { CLAUDE_MODELS };

export type SettingsDto = {
  searchRules: SearchRules;
  linkedinEnabled: boolean;
  claudeModel: string;
  claudeKeyMasked: string | null;
  employers: Employer[];
};

export async function loadSettings(db: Db, userId: string): Promise<SettingsDto> {
  // Two independent reads in parallel: one round trip of latency, not two.
  const [s, employers] = await Promise.all([getSettings(db, userId), listEmployers(db, userId)]);
  return toDto(s, employers);
}

function toDto(s: Awaited<ReturnType<typeof getSettings>>, employers: Employer[]): SettingsDto {
  return {
    searchRules: normalizeSearchRules(s.searchRules),
    linkedinEnabled: s.linkedinEnabled,
    claudeModel: s.claudeModel ?? CLAUDE_MODELS[0],
    claudeKeyMasked: s.claudeKeyMasked,
    employers,
  };
}

/** Accepts only the known fields; anything else in the body is ignored. */
export async function updateSettings(db: Db, userId: string, body: unknown): Promise<SettingsDto> {
  const b = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const input: Parameters<typeof saveSettings>[2] = {};
  if (b.searchRules !== undefined) input.searchRules = normalizeSearchRules(b.searchRules);
  if (b.linkedinEnabled !== undefined) input.linkedinEnabled = b.linkedinEnabled === true;
  if (b.claudeModel !== undefined) {
    if (!CLAUDE_MODELS.includes(b.claudeModel as (typeof CLAUDE_MODELS)[number])) throw new ValidationError("Unknown model");
    input.claudeModel = b.claudeModel as string;
  }
  if (b.claudeKey !== undefined) {
    if (b.claudeKey !== null && typeof b.claudeKey !== "string") throw new ValidationError("Invalid key");
    input.claudeKey = b.claudeKey as string | null;
  }
  const [saved, employers] = await Promise.all([saveSettings(db, userId, input), listEmployers(db, userId)]);
  return toDto(saved, employers);
}

export async function addEmployerFromUrl(db: Db, userId: string, name: string, url: string): Promise<Employer> {
  const detected = detectSource(url);
  if (!detected) {
    throw new ValidationError(
      "We can't read that career site yet. Supported: Lever, Greenhouse, SmartRecruiters, Workday, Oracle, Workable.",
    );
  }
  const { adapter, ...config } = detected;
  return addEmployer(db, userId, { name, platform: adapter, config });
}

export const removeUserEmployer = removeEmployer;

export async function eraseAccountData(db: Db, userId: string, confirm: unknown): Promise<void> {
  if (confirm !== "DELETE") throw new ValidationError('Type "DELETE" to confirm');
  await deleteAllUserData(db, userId);
}
