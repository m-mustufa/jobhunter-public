"use client";

import { useEffect, useRef, useState } from "react";
import { DownloadIcon, ExternalLinkIcon, Spinner } from "@/app/components/jobs/icons";
import { FreeTailorState } from "@/lib/jobs/types";

export function FreeTailorModal({
  state,
  onCopyPrompt,
  onOpenClaudeDesktop,
  onRetryPrompt,
  onPasteFromClipboard,
  onSubmitPaste,
  onClose,
}: {
  state: FreeTailorState;
  onCopyPrompt: () => void;
  onOpenClaudeDesktop: () => void;
  onRetryPrompt: () => void;
  onPasteFromClipboard: () => void;
  onSubmitPaste: (text: string) => void;
  onClose: () => void;
}) {
  const {
    item,
    promptLoading,
    prompt,
    promptError,
    clipboardError,
    pasteText,
    importing,
    importError,
    copied,
    hasCorrection,
  } = state;
  const { job } = item;
  // Local, not lifted to the parent on every keystroke — Home re-renders the
  // full job list and the selected job's A4 CV preview on any state change,
  // which made typing here noticeably janky (measured ~120ms+ per keydown).
  // The parent still owns `pasteText` as the seed value for resets (opening
  // fresh, a clipboard paste, a correction) — see `key` at the call site.
  const [localPasteText, setLocalPasteText] = useState(pasteText);
  const canSubmit = localPasteText.trim().length > 0 && !importing;

  // A failed import silently swaps in a corrected prompt up at step 1 while
  // the client's attention (and scroll position) is down at step 2 where
  // they just clicked Import — jump back to it so the fix is impossible to
  // miss instead of something they'd have to notice and scroll up for.
  const scrollRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (hasCorrection) scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [prompt, hasCorrection]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div
        ref={scrollRef}
        className="scroll-thin max-h-[95vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-line bg-surface p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold leading-snug text-bright">{job.title}</h3>
            <p className="text-sm text-soft">{job.company}</p>
          </div>
          <button onClick={onClose} className="shrink-0 text-soft transition hover:text-bright" aria-label="Close">
            ✕
          </button>
        </div>
        <p className="mt-2 text-xs text-soft/70 d-none">
          Free alternative to "Tailor CV for this job" — uses your own Claude account instead of this app's AI
          budget. Claude Desktop can open with the prompt already filled in.
        </p>

        {/* Step 1: hand the generated prompt to Claude */}
        <div className="mt-5">
          <div className="mb-2 font-mono text-[11px] uppercase tracking-[0.15em] text-soft">
            1. {hasCorrection ? "Send this UPDATED prompt to Claude" : "Send this prompt to Claude"}
          </div>

          {promptLoading && (
            <div className="flex items-center gap-3 rounded-lg border border-line bg-ink/60 px-3 py-3 text-sm text-soft">
              <Spinner />
              Building the prompt from your profile…
            </div>
          )}

          {!promptLoading && promptError && (
            <div className="rounded-lg border border-weak/30 bg-weak/10 p-3 text-sm text-weak">
              {promptError}
              <button
                onClick={onRetryPrompt}
                className="ml-2 underline underline-offset-4 hover:text-weak/80"
              >
                Try again
              </button>
            </div>
          )}

          {!promptLoading && !promptError && prompt && (
            <>
              <textarea
                readOnly
                value={prompt}
                rows={6}
                className="scroll-thin w-full resize-none rounded-lg border border-line bg-ink px-3 py-2.5 font-mono text-xs leading-relaxed text-soft/80 outline-none"
                onFocus={(e) => e.currentTarget.select()}
              />
              <div className="mt-2 flex flex-wrap gap-2">
                {job.applyLink && (
                  <a
                    href={job.applyLink}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3.5 py-2 text-sm text-soft transition hover:border-beacon/60 hover:text-bright"
                  >
                    View job posting ↗
                  </a>
                )}
                <button
                  onClick={onCopyPrompt}
                  className={`inline-flex items-center gap-1.5 rounded-lg border border-line px-3.5 py-2 text-sm text-soft transition hover:border-beacon/60 hover:text-bright ${
                    hasCorrection ? "animate-flashHighlight" : ""
                  }`}
                >
                  <DownloadIcon />
                  {copied ? "Copied ✓" : hasCorrection ? "Copy updated prompt" : "Copy prompt"}
                </button>
                <button
                  onClick={onOpenClaudeDesktop}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-beacon px-3.5 py-2 text-sm font-medium text-ink transition hover:brightness-105"
                >
                  <ExternalLinkIcon />
                  Open in Claude Desktop
                </button>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-soft/60">
                Claude Desktop will open with the prompt filled in. Don&apos;t have it?{" "}
                <a
                  href="https://claude.com/download"
                  target="_blank"
                  rel="noreferrer"
                  className="text-beacon underline underline-offset-4 hover:text-beacon/80"
                >
                  Install Claude Desktop
                </a>
                .
              </p>
              {clipboardError && <p className="mt-2 text-sm text-weak">{clipboardError}</p>}
            </>
          )}
        </div>

        {/* Step 2: paste the reply back in */}
        <div className="mt-5">
          <div className="mb-2 font-mono text-[11px] uppercase tracking-[0.15em] text-soft">
            2. Paste Claude's full reply here
          </div>
          <button
            onClick={onPasteFromClipboard}
            disabled={importing}
            className="mb-2 inline-flex items-center gap-1.5 rounded-lg border border-line px-3.5 py-2 text-sm text-soft transition hover:border-beacon/60 hover:text-bright disabled:cursor-not-allowed disabled:opacity-50"
          >
            Paste reply from clipboard
          </button>
          <textarea
            value={localPasteText}
            onChange={(e) => setLocalPasteText(e.target.value)}
            disabled={importing}
            rows={6}
            placeholder="Paste everything Claude replied with, including the opening { and closing } — nothing else needed."
            className="scroll-thin w-full resize-none rounded-lg border border-line bg-ink px-3 py-2.5 text-sm leading-relaxed text-bright outline-none placeholder:text-soft/40 focus:border-beacon/60 disabled:opacity-60"
          />
          {importError && hasCorrection && (
            <button
              type="button"
              onClick={onCopyPrompt}
              className="mt-2 w-full rounded-lg border border-beacon/40 bg-beacon/10 px-3.5 py-3 text-left text-sm text-beacon transition hover:bg-beacon/20"
            >
              {copied
                ? "Copied ✓ — now open Claude, send it again, then paste the new reply in the box above."
                : "Needs one fix — click to copy the updated prompt above, send it to Claude again, then paste the new reply in the box above."}
              {/* What the check found. The updated prompt carries the previous reply, so Claude only fixes this. */}
              <span className="mt-1.5 block text-xs leading-relaxed text-beacon/80">{importError}</span>
            </button>
          )}
          {importError && !hasCorrection && <p className="mt-2 text-sm text-weak">{importError}</p>}
          <button
            onClick={() => onSubmitPaste(localPasteText)}
            disabled={!canSubmit}
            aria-busy={importing}
            className="mt-3 inline-flex items-center gap-2 rounded-lg bg-beacon px-5 py-2.5 text-sm font-medium text-ink transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {importing && <Spinner className="border-ink/25 border-t-ink" />}
            {importing ? "Importing…" : "Import & generate CV"}
          </button>
        </div>
      </div>
    </div>
  );
}
