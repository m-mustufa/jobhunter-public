import "server-only";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { clerkConfigured } from "./mode";

export class UnauthorizedError extends Error {
  constructor() {
    super("Sign in required");
  }
}

/** Id used for the single user in password (self-hosted) mode. */
export const LOCAL_USER_ID = "local";

/**
 * The signed-in user's id. Every API route that touches user data must call this and pass
 * the id to the data layer; never read a user id from the request body or query string.
 */
export async function requireUser(): Promise<string> {
  if (clerkConfigured()) {
    const { userId } = await auth();
    if (!userId) throw new UnauthorizedError();
    return userId;
  }
  // Password mode: the middleware has already checked the shared password.
  return LOCAL_USER_ID;
}

/** Turns UnauthorizedError into a 401 response; rethrows anything else. */
export function toErrorResponse(err: unknown): NextResponse {
  if (err instanceof UnauthorizedError) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  throw err;
}
