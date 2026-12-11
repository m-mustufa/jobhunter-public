import "server-only";
import { NextResponse } from "next/server";
import { getReadyDb } from "@/lib/db/ready";
import { checkRate, type LimitName } from "./rateLimit";

/** Returns a 429 response when the user is over the limit, otherwise null. Fails open if the check itself errors. */
export async function limitOrNull(userId: string, name: LimitName): Promise<NextResponse | null> {
  try {
    const r = await checkRate(await getReadyDb(), userId, name);
    if (r.allowed) return null;
    return NextResponse.json(
      { error: "You are doing that too often. Please try again later." },
      { status: 429, headers: { "retry-after": String(r.retryAfterSec) } },
    );
  } catch (error) {
    console.error("rate limit check failed", error);
    return null; // a broken counter must not take the app down
  }
}
