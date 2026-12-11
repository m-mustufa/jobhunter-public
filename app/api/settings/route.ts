import { NextResponse } from "next/server";
import { requireUser, toErrorResponse } from "@/lib/auth/requireUser";
import { getReadyDb } from "@/lib/db/ready";
import { limitOrNull } from "@/lib/rateLimit.server";
import { ValidationError } from "@/lib/settings/repo";
import { loadSettings, updateSettings } from "@/lib/settings/service";

export const dynamic = "force-dynamic";

function fail(err: unknown) {
  if (err instanceof ValidationError) return NextResponse.json({ error: err.message }, { status: 400 });
  return toErrorResponse(err);
}

export async function GET() {
  try {
    const userId = await requireUser();
    return NextResponse.json(await loadSettings(await getReadyDb(), userId));
  } catch (err) {
    return fail(err);
  }
}

export async function PUT(req: Request) {
  try {
    const userId = await requireUser();
    const limited = await limitOrNull(userId, "settingsWrite");
    if (limited) return limited;
    const body = await req.json().catch(() => null);
    return NextResponse.json(await updateSettings(await getReadyDb(), userId, body));
  } catch (err) {
    return fail(err);
  }
}
