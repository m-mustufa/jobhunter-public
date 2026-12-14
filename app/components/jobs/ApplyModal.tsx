"use client";

import { DownloadIcon, ExternalLinkIcon } from "@/app/components/jobs/icons";
import { BatchItem } from "@/lib/types";

export function ApplyModal({
  item,
  busy,
  onDownloadResume,
  onDownloadCoverLetter,
  onGoToPosting,
  onClose,
  formatLabel,
}: {
  item: BatchItem;
  busy: string | null;
  onDownloadResume: (item: BatchItem) => void;
  onDownloadCoverLetter: (item: BatchItem) => void;
  onGoToPosting: () => void;
  onClose: () => void;
  formatLabel: string;
}) {
  const { job } = item;
  const resumeBusy = busy === `resume:${job.id}`;
  const letterBusy = busy === `letter:${job.id}`;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-2xl border border-line bg-surface p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold leading-snug text-bright">{job.title}</h3>
            <p className="text-sm text-soft">{job.company}</p>
          </div>
          <button
            onClick={onClose}
            className="shrink-0 text-soft transition hover:text-bright"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-soft">
          Download the tailored resume and cover letter for this role, then open the posting to apply.
        </p>

        <div className="mt-5 grid grid-cols-3 gap-2">
          <button
            onClick={() => onDownloadResume(item)}
            disabled={resumeBusy}
            className="flex justify-center flex-row items-center gap-1.5 rounded-lg border border-line px-2 py-3 text-xs text-soft transition hover:border-beacon/60 hover:text-bright disabled:opacity-50"
          >
            {resumeBusy ? "Preparing…" : "Resume"}
            <DownloadIcon />
          </button>
          <button
            onClick={() => onDownloadCoverLetter(item)}
            disabled={letterBusy}
            className="flex justify-center flex-row items-center gap-1.5 rounded-lg border border-line px-2 py-3 text-xs text-soft transition hover:border-beacon/60 hover:text-bright disabled:opacity-50"
          >
            {letterBusy ? "Preparing…" : "Cover Letter"}
            <DownloadIcon />
          </button>
          <button
            onClick={onGoToPosting}
            disabled={!job.applyLink}
            className="flex justify-center flex-row items-center gap-1.5 rounded-lg bg-beacon px-2 py-3 text-xs font-medium text-ink transition hover:brightness-105 disabled:opacity-50"
          >
            Job Post
            <ExternalLinkIcon />
          </button>
        </div>
        <p className="mt-3 text-center font-mono text-[10px] text-soft/60">Downloads as {formatLabel}.</p>
      </div>
    </div>
  );
}
