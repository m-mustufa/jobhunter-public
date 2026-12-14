"use client";

import { useEffect, useState } from "react";

// nothing can be clicked until the load ends. The panel itself only appears
// after a short delay, so a fast load does not flash it.
export function LoadingOverlay({ kind }: { kind: "load" | "refresh" | "linkedin" }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const title =
    kind === "refresh" ? "Refreshing listings…" : kind === "linkedin" ? "Syncing LinkedIn…" : "Loading jobs…";
  const detail =
    kind === "linkedin"
      ? "Fetching LinkedIn listings. This can take a moment."
      : "Checking employer career sites. This can take up to a minute.";
  const showPanel = seconds >= 1;

  return (
    <div
      className={`fixed inset-0 z-[100] flex cursor-wait items-center justify-center p-5 transition ${
        showPanel ? "bg-ink/85 backdrop-blur-sm" : "bg-transparent"
      }`}
      role="status"
      aria-live="polite"
      aria-label={title}
      data-testid="loading-lock"
    >
      {showPanel && (
        <div className="flex min-w-[260px] flex-col items-center rounded-2xl border border-line bg-surface px-8 py-7 text-center shadow-2xl">
          <span
            className="h-10 w-10 animate-spin rounded-full border-4 border-beacon/20 border-t-beacon"
            aria-hidden="true"
          />
          <p className="mt-4 font-display text-base font-semibold text-bright">{title}</p>
          <p className="mt-1 text-xs text-soft">{detail}</p>
          <p className="mt-3 font-mono text-[11px] text-soft/70">{seconds}s</p>
        </div>
      )}
    </div>
  );
}

export function TailoringOverlay() {
  return (
    <div
      className="fixed inset-0 z-[100] flex cursor-wait items-center justify-center bg-ink/85 p-5 backdrop-blur-sm"
      role="status"
      aria-live="assertive"
      aria-label="Tailoring CV with Claude"
    >
      <div className="flex min-w-[260px] flex-col items-center rounded-2xl border border-line bg-surface px-8 py-7 text-center shadow-2xl">
        <span
          className="h-10 w-10 animate-spin rounded-full border-4 border-beacon/20 border-t-beacon"
          aria-hidden="true"
        />
        <p className="mt-4 font-display text-base font-semibold text-bright">
          Tailoring with Claude…
        </p>
        <p className="mt-1 text-xs text-soft">Please wait while your CV is prepared.</p>
      </div>
    </div>
  );
}
