"use client";

import Link from "next/link";
import { useEffect } from "react";

/** Shown when a page throws while rendering, so one failure never leaves a blank screen. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // The message can contain internal details, so only the digest (an opaque id) is logged here.
    console.error("page error", error.digest ?? "no-digest");
  }, [error]);

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 text-center">
      <h1 className="font-display text-2xl text-bright">Something went wrong</h1>
      <p className="mt-2 text-sm text-soft">
        This page hit a problem. Your saved settings and jobs are safe. Try again, or go back to the start.
      </p>
      <div className="mt-6 flex gap-3">
        <button type="button" onClick={reset} className="rounded-lg bg-beacon px-5 py-2.5 text-sm font-semibold text-ink transition hover:opacity-90">
          Try again
        </button>
        <Link href="/" className="rounded-lg border border-line bg-raised px-5 py-2.5 text-sm text-soft transition hover:border-beacon/60 hover:text-bright">
          Home
        </Link>
      </div>
      {error.digest && <p className="mt-6 font-mono text-xs text-soft/60">Reference: {error.digest}</p>}
    </main>
  );
}
