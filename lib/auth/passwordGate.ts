import { NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE, authCookieOptions, checkSession, sessionToken } from "@/lib/siteAuth";

/** Single-user mode: one shared SITE_PASSWORD. Used only when Clerk is not configured. */
export async function passwordGate(req: NextRequest) {
  const sitePassword = process.env.SITE_PASSWORD;
  // No password configured: local dev stays open, but production refuses to
  // serve rather than quietly running the whole site (and its paid API routes)
  // without a gate.
  if (!sitePassword) {
    if (process.env.NODE_ENV === "production") {
      return new NextResponse("SITE_PASSWORD is not set", { status: 503 });
    }
    return NextResponse.next();
  }

  const session = await checkSession(req.cookies.get(AUTH_COOKIE)?.value, sitePassword);
  if (session === "valid") return NextResponse.next();
  if (session === "legacy") {
    // Signed in before the cookie held a token instead of the password: let them
    // through and replace the cookie, so nobody has to sign in again.
    const response = NextResponse.next();
    response.cookies.set(AUTH_COOKIE, await sessionToken(sitePassword), authCookieOptions());
    return response;
  }

  const loginUrl = new URL("/login", req.url);
  return NextResponse.redirect(loginUrl);
}
