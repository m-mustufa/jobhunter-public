import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
vi.mock("@clerk/nextjs/server", () => ({
  auth: () => authMock(),
  clerkMiddleware: (handler: unknown) => handler,
  createRouteMatcher: () => () => false,
}));

import { LOCAL_USER_ID, requireUser, toErrorResponse, UnauthorizedError } from "@/lib/auth/requireUser";
import { clerkConfigured } from "@/lib/auth/mode";

afterEach(() => {
  vi.unstubAllEnvs();
  authMock.mockReset();
});

describe("clerkConfigured", () => {
  it("needs both keys", () => {
    vi.stubEnv("CLERK_SECRET_KEY", "sk_test_x");
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");
    expect(clerkConfigured()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_x");
    expect(clerkConfigured()).toBe(true);
  });
});

describe("requireUser", () => {
  it("returns the Clerk user id when signed in", async () => {
    vi.stubEnv("CLERK_SECRET_KEY", "sk_test_x");
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_x");
    authMock.mockResolvedValue({ userId: "user_123" });
    expect(await requireUser()).toBe("user_123");
  });

  it("throws when signed out, and that becomes a 401", async () => {
    vi.stubEnv("CLERK_SECRET_KEY", "sk_test_x");
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_x");
    authMock.mockResolvedValue({ userId: null });
    const err = await requireUser().catch((e) => e);
    expect(err).toBeInstanceOf(UnauthorizedError);
    const res = toErrorResponse(err);
    expect(res.status).toBe(401);
  });

  it("rethrows unexpected errors instead of hiding them", () => {
    expect(() => toErrorResponse(new Error("boom"))).toThrow("boom");
  });

  it("uses a fixed local user in password mode and never calls Clerk", async () => {
    vi.stubEnv("CLERK_SECRET_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");
    expect(await requireUser()).toBe(LOCAL_USER_ID);
    expect(authMock).not.toHaveBeenCalled();
  });
});

describe("middleware dispatch", () => {
  it("uses the password gate when Clerk is not configured", async () => {
    vi.stubEnv("CLERK_SECRET_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");
    vi.stubEnv("SITE_PASSWORD", "pw");
    const { middleware } = await import("@/middleware");
    const res = await middleware(new NextRequest("http://localhost/"));
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get("location") || "").pathname).toBe("/login");
  });
});
