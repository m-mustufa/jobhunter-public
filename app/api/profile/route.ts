import { NextResponse } from "next/server";
import { requireUser, toErrorResponse } from "@/lib/auth/requireUser";
import { getReadyDb } from "@/lib/db/ready";
import { sanitizeProfile } from "@/lib/profile";
import { getSettings, saveSettings, ValidationError } from "@/lib/settings/repo";

export const dynamic = "force-dynamic";

// GET/PUT the signed-in user's own Profile + Master CV, stored with their settings.
// The user id comes from the session, never from the request.
export async function GET() {
  try {
    const userId = await requireUser();
    const stored = (await getSettings(await getReadyDb(), userId)).profile as { profile?: unknown; masterCV?: unknown };
    if (!stored?.profile || typeof stored.masterCV !== "string") return NextResponse.json({ found: false });
    return NextResponse.json({ found: true, profile: sanitizeProfile(stored.profile as never), masterCV: stored.masterCV });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PUT(req: Request) {
  let userId: string;
  try {
    userId = await requireUser();
  } catch (error) {
    return toErrorResponse(error);
  }
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const { profile, masterCV } = body || {};
  if (!profile || typeof masterCV !== "string") {
    return NextResponse.json({ error: "Both profile and masterCV are required." }, { status: 400 });
  }
  try {
    // Known fields only, every list a list and every text a string.
    await saveSettings(await getReadyDb(), userId, { profile: { profile: sanitizeProfile(profile), masterCV } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof ValidationError) return NextResponse.json({ error: error.message }, { status: 413 });
    throw error;
  }
}
