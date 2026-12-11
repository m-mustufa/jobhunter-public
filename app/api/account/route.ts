import { NextResponse } from "next/server";
import { requireUser, toErrorResponse } from "@/lib/auth/requireUser";
import { getReadyDb } from "@/lib/db/ready";
import { ValidationError } from "@/lib/settings/repo";
import { eraseAccountData } from "@/lib/settings/service";

export const dynamic = "force-dynamic";

/** Erases everything we store for the signed-in user. The Clerk login itself is deleted separately. */
export async function DELETE(req: Request) {
  try {
    const userId = await requireUser();
    const body = (await req.json().catch(() => null)) as { confirm?: unknown } | null;
    await eraseAccountData(await getReadyDb(), userId, body?.confirm);
    return NextResponse.json({ erased: true });
  } catch (err) {
    if (err instanceof ValidationError) return NextResponse.json({ error: err.message }, { status: 400 });
    return toErrorResponse(err);
  }
}
