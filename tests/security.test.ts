import { describe, expect, it, vi } from "vitest";
import { BadJsonError, BodyTooLargeError, isCrossSiteWrite, readJsonBody } from "@/lib/http/guards";

const h = (o: Record<string, string>) => new Headers(o);

describe("isCrossSiteWrite", () => {
  it("lets reads through, whatever the origin", () => {
    expect(isCrossSiteWrite("GET", h({ origin: "https://evil.example" }), "app.example")).toBe(false);
  });
  it("lets a same-site write through", () => {
    expect(isCrossSiteWrite("POST", h({ origin: "https://app.example" }), "app.example")).toBe(false);
    expect(isCrossSiteWrite("PUT", h({ "sec-fetch-site": "same-origin", origin: "https://app.example" }), "app.example")).toBe(false);
  });
  it("refuses a write sent from another site", () => {
    expect(isCrossSiteWrite("POST", h({ origin: "https://evil.example" }), "app.example")).toBe(true);
    expect(isCrossSiteWrite("DELETE", h({ "sec-fetch-site": "cross-site" }), "app.example")).toBe(true);
    expect(isCrossSiteWrite("PUT", h({ origin: "null" }), "app.example")).toBe(true);
    expect(isCrossSiteWrite("POST", h({ origin: "not a url" }), "app.example")).toBe(true);
  });
  it("does not treat a request with no Origin (a script, not a browser form) as forgery", () => {
    expect(isCrossSiteWrite("POST", h({}), "app.example")).toBe(false);
  });
});

describe("readJsonBody", () => {
  const post = (body: string, headers: Record<string, string> = {}) =>
    new Request("http://localhost/x", { method: "POST", body, headers });
  it("parses JSON within the limit", async () => {
    expect(await readJsonBody(post('{"a":1}'), 100)).toEqual({ a: 1 });
  });
  it("refuses an oversized body, by declared length and by actual size", async () => {
    await expect(readJsonBody(post("{}", { "content-length": "5000" }), 100)).rejects.toBeInstanceOf(BodyTooLargeError);
    await expect(readJsonBody(post(JSON.stringify({ a: "x".repeat(500) })), 100)).rejects.toBeInstanceOf(BodyTooLargeError);
  });
  it("rejects invalid JSON", async () => {
    await expect(readJsonBody(post("{nope"), 100)).rejects.toBeInstanceOf(BadJsonError);
  });
});

describe("routes that need sign-in", () => {
  it("analyze/prompt and employers return 401 for a signed-out caller", async () => {
    vi.resetModules();
    vi.doMock("@/lib/auth/requireUser", () => {
      class UnauthorizedError extends Error {}
      return {
        UnauthorizedError,
        requireUser: async () => { throw new UnauthorizedError(); },
        toErrorResponse: () => Response.json({ error: "Sign in required" }, { status: 401 }),
      };
    });
    vi.doMock("@/lib/rateLimit.server", () => ({ limitOrNull: async () => null }));
    const prompt = await import("@/app/api/analyze/prompt/route");
    const imp = await import("@/app/api/analyze/import/route");
    const employers = await import("@/app/api/employers/route");
    const post = () => new Request("http://localhost/x", { method: "POST", body: "{}" });
    expect((await prompt.POST(post())).status).toBe(401);
    expect((await imp.POST(post())).status).toBe(401);
    expect((await employers.GET()).status).toBe(401);
    vi.doUnmock("@/lib/auth/requireUser");
  });
  it("analyze/prompt refuses an oversized body with 413", async () => {
    vi.resetModules();
    vi.doMock("@/lib/auth/requireUser", () => ({ requireUser: async () => "alice", toErrorResponse: () => Response.json({}, { status: 401 }) }));
    vi.doMock("@/lib/rateLimit.server", () => ({ limitOrNull: async () => null }));
    const prompt = await import("@/app/api/analyze/prompt/route");
    const big = JSON.stringify({ job: { title: "x", description: "y".repeat(500_000) }, profile: {} });
    expect((await prompt.POST(new Request("http://localhost/x", { method: "POST", body: big }))).status).toBe(413);
  });
});
