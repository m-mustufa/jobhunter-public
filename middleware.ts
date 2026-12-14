import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextFetchEvent, NextRequest, NextResponse } from "next/server";
import { clerkConfigured } from "@/lib/auth/mode";
import { passwordGate } from "@/lib/auth/passwordGate";
import { isCrossSiteWrite } from "@/lib/http/guards";

const isPublic = createRouteMatcher(["/sign-in(.*)", "/sign-up(.*)", "/privacy", "/terms"]);

const clerkGate = clerkMiddleware(async (auth, req) => {
  if (isPublic(req)) return;
  const { userId } = await auth();
  if (userId) return;
  // API callers get a 401; people get sent to sign in.
  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }
  const url = new URL("/sign-in", req.url);
  return NextResponse.redirect(url);
});

export async function middleware(req: NextRequest, event?: NextFetchEvent): Promise<NextResponse> {
  // Refuse a write that a browser sent from another site (CSRF), before anything else runs.
  if (req.nextUrl.pathname.startsWith("/api/") && isCrossSiteWrite(req.method, req.headers, req.nextUrl.host)) {
    return NextResponse.json({ error: "Cross-site request refused." }, { status: 403 });
  }
  if (clerkConfigured()) return (await clerkGate(req, event as NextFetchEvent)) as NextResponse;
  return passwordGate(req);
}

export const config = {
  // Gate every page and every API route (the API routes are exactly what
  // costs money) except the login page itself, the login submit endpoint,
  // static assets, and the scheduled sync, which checks its own secret.
  matcher: ["/((?!login|api/login|api/cron|_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
