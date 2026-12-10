import "server-only";
import type { ClaudeCredentials } from "@/lib/analyzeJob";
import { clerkConfigured } from "@/lib/auth/mode";
import { getReadyDb } from "@/lib/db/ready";
import { CLAUDE_MODELS } from "./models";
import { getClaudeKey, getSettings } from "./repo";

/**
 * Whose Claude key pays for a request.
 * - Accounts mode: only the signed-in user's own key (set in Settings). We never fall back to a
 *   key from the server's environment, or strangers would spend the operator's money.
 * - Self-hosted password mode: the user's saved key if any, else ANTHROPIC_API_KEY from the environment.
 */
export async function resolveClaude(userId: string): Promise<ClaudeCredentials | null> {
  const envKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!clerkConfigured() && envKey && !process.env.DATABASE_URL) {
    return { apiKey: envKey, model: process.env.ANTHROPIC_MODEL || CLAUDE_MODELS[0] };
  }
  const db = await getReadyDb();
  const [apiKey, settings] = await Promise.all([getClaudeKey(db, userId), getSettings(db, userId)]);
  if (apiKey) return { apiKey, model: settings.claudeModel ?? CLAUDE_MODELS[0] };
  if (!clerkConfigured() && envKey) return { apiKey: envKey, model: process.env.ANTHROPIC_MODEL || CLAUDE_MODELS[0] };
  return null;
}
