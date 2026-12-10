import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getClaudeKey = vi.fn();
const getSettings = vi.fn();
vi.mock("@/lib/db/ready", () => ({ getReadyDb: async () => ({}) }));
vi.mock("@/lib/settings/repo", () => ({
  getClaudeKey: (...a: unknown[]) => getClaudeKey(...a),
  getSettings: (...a: unknown[]) => getSettings(...a),
}));

import { analyzeJobForCandidate, LiveAnalysisError } from "@/lib/analyzeJob";
import { resolveClaude } from "@/lib/settings/claude";

const accounts = () => {
  vi.stubEnv("CLERK_SECRET_KEY", "sk_test_x");
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_x");
};
const selfHosted = () => {
  vi.stubEnv("CLERK_SECRET_KEY", "");
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");
};

beforeEach(() => {
  getClaudeKey.mockReset();
  getSettings.mockReset();
  vi.stubEnv("DATABASE_URL", "postgres://x");
});
afterEach(() => vi.unstubAllEnvs());

describe("resolveClaude", () => {
  it("uses the signed-in user's own key and model", async () => {
    accounts();
    getClaudeKey.mockResolvedValue("sk-ant-mine");
    getSettings.mockResolvedValue({ claudeModel: "claude-opus-5-5" });
    expect(await resolveClaude("u1")).toEqual({ apiKey: "sk-ant-mine", model: "claude-opus-5-5" });
    expect(getClaudeKey).toHaveBeenCalledWith(expect.anything(), "u1");
  });

  it("never falls back to the server's key in accounts mode", async () => {
    accounts();
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-operator");
    getClaudeKey.mockResolvedValue(null);
    getSettings.mockResolvedValue({ claudeModel: null });
    expect(await resolveClaude("u1")).toBeNull();
  });

  it("falls back to the server's key only when self-hosted", async () => {
    selfHosted();
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-owner");
    getClaudeKey.mockResolvedValue(null);
    getSettings.mockResolvedValue({ claudeModel: null });
    expect(await resolveClaude("local")).toEqual({ apiKey: "sk-ant-owner", model: "claude-sonnet-5-5" });
  });

  it("self-hosted with only an env key and no database needs no database", async () => {
    selfHosted();
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-owner");
    vi.stubEnv("DATABASE_URL", "");
    expect(await resolveClaude("local")).toEqual({ apiKey: "sk-ant-owner", model: "claude-sonnet-5-5" });
    expect(getClaudeKey).not.toHaveBeenCalled();
  });
});

describe("tailoring without a key", () => {
  it("asks the user to add their key (402), before doing any work", async () => {
    const err = await analyzeJobForCandidate(
      { id: "1", title: "t", company: "c", location: "l", description: "d".repeat(500) },
      {} as never,
      null,
    ).catch((e) => e);
    expect(err).toBeInstanceOf(LiveAnalysisError);
    expect(err.status).toBe(402);
    expect(err.message).toContain("Settings");
  });
});
