import { NextResponse } from "next/server";
import { requireUser, toErrorResponse } from "@/lib/auth/requireUser";
import { getReadyDb } from "@/lib/db/ready";
import { limitOrNull } from "@/lib/rateLimit.server";
import { ValidationError } from "@/lib/settings/repo";
import { addEmployerFromUrl, removeUserEmployer } from "@/lib/settings/service";

export const dynamic = "force-dynamic";

function fail(err: unknown) {
  if (err instanceof ValidationError) return NextResponse.json({ error: err.message }, { status: 400 });
  return toErrorResponse(err);
}

export async function POST(req: Request) {
  try {
    const userId = await requireUser();
    const limited = await limitOrNull(userId, "employerAdd");
    if (limited) return limited;
    const body = (await req.json().catch(() => null)) as { name?: unknown; url?: unknown } | null;
    if (typeof body?.name !== "string" || typeof body?.url !== "string") {
      throw new ValidationError("name and url are required");
    }
    return NextResponse.json(await addEmployerFromUrl(await getReadyDb(), userId, body.name, body.url));
  } catch (err) {
    return fail(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const userId = await requireUser();
    const id = Number(new URL(req.url).searchParams.get("id"));
    if (!Number.isInteger(id)) throw new ValidationError("id is required");
    const removed = await removeUserEmployer(await getReadyDb(), userId, id);
    return NextResponse.json({ removed }, { status: removed ? 200 : 404 });
  } catch (err) {
    return fail(err);
  }
}
