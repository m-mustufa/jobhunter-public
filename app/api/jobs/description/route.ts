import { NextResponse } from "next/server";
import { requireUser, toErrorResponse } from "@/lib/auth/requireUser";
import { getReadyDb } from "@/lib/db/ready";
import { getJobDescription } from "@/lib/crawl/service";
import { ADAPTERS } from "@/lib/freeJobs/adapters";

// A single listing's full description, for when a job is opened or tailored. It is read from the
// career site the first time and saved for everyone after that.
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req: Request) {
  try {
    await requireUser();
  } catch (error) {
    return toErrorResponse(error);
  }
  const id = new URL(req.url).searchParams.get("id")?.trim();
  if (!id) return NextResponse.json({ error: "A job id is required." }, { status: 400 });
  try {
    const description = await getJobDescription(await getReadyDb(), id, ADAPTERS, AbortSignal.timeout(20_000));
    if (!description) {
      return NextResponse.json(
        { error: "That listing is no longer available. Refresh the listings and try again." },
        { status: 404 },
      );
    }
    return NextResponse.json({ description });
  } catch (error) {
    console.error("job description failed", error);
    return NextResponse.json({ error: "The job description could not be loaded. Please try again shortly." }, { status: 502 });
  }
}
