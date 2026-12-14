"use client";

import { A4DocumentPreview } from "@/app/components/A4DocumentPreview";
import { TailoredCVPreview } from "@/app/components/jobs/TailoredCVPreview";
import { TabBtn } from "@/app/components/ui";
import { serializeCVText } from "@/lib/cvDocument";
import { timeAgo } from "@/lib/jobs/format";
import { BatchItem, Profile } from "@/lib/types";

export function AnalysisPanel({
  item,
  profile,
  formatLabel,
  tab,
  setTab,
  copy,
  copied,
  busy,
  actionError,
  onApply,
  onTailor,
  onRewrite,
  onFreeTailor,
  onDownloadLetter,
}: {
  item: BatchItem | null;
  profile: Profile;
  formatLabel: string;
  tab: "cv" | "letter";
  setTab: (t: "cv" | "letter") => void;
  copy: (t: string, label: string) => void;
  copied: string | null;
  busy: string | null;
  actionError: string | null;
  onApply: (item: BatchItem) => void;
  onTailor: (item: BatchItem) => void;
  onRewrite: (item: BatchItem) => void;
  onFreeTailor: (item: BatchItem) => void;
  onDownloadLetter: (item: BatchItem) => void;
}) {
  if (!item) {
    return (
      <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-line bg-surface p-8 text-center">
        <div className="font-mono text-xs uppercase tracking-[0.15em] text-soft/60">
          Select a vacancy
        </div>
        <p className="mt-3 max-w-xs text-soft">
          Pick any result on the left to tailor and preview its CV and cover letter.
        </p>
      </div>
    );
  }

  const { job, analysis } = item;
  const tailoring = busy === `tailor:${job.id}`;

  return (
    <div className="rounded-2xl border border-line bg-surface p-5">
      <div className="mb-1 font-mono text-[11px] uppercase tracking-[0.15em] text-soft">
        Application documents
      </div>
      <h2 className="font-display text-lg font-semibold leading-snug text-bright">
        {job.title}
      </h2>
      <p className="text-sm text-soft">{job.company}</p>

      {!analysis && (
        <div className="mt-6">
          <p className="text-sm leading-relaxed text-soft">
            Tailor your CV and cover letter specifically for this vacancy.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              onClick={() => onTailor(item)}
              disabled={tailoring}
              aria-busy={tailoring}
              className="inline-flex items-center gap-2 rounded-lg bg-beacon px-5 py-2.5 text-sm font-medium text-ink transition hover:brightness-105 disabled:opacity-60"
            >
              {tailoring && (
                <span
                  className="h-4 w-4 animate-spin rounded-full border-2 border-ink/25 border-t-ink"
                  aria-hidden="true"
                />
              )}
              <span>
                {tailoring ? "Tailoring with Claude…" : "Tailor CV for this job"}
              </span>
            </button>
            <button
              onClick={() => onFreeTailor(item)}
              disabled={tailoring}
              className="inline-flex items-center rounded-lg border border-line bg-raised px-4 py-2.5 text-sm text-soft transition hover:border-beacon/60 hover:text-bright disabled:opacity-60"
            >
              Tailor for free via Claude Desktop ↗
            </button>
          </div>
          <p className="mt-2 font-mono text-[10px] text-soft/60">
            Runs one AI call to generate a precise, truthful CV, cover letter, and audit trail for
            this specific role.
          </p>
        </div>
      )}

      {analysis && (
        <div className="mt-5">
          <div className="mb-5 flex flex-col gap-3 rounded-lg border border-good/30 bg-good/10 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-good">
                CV already tailored for this job
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-soft">
                Your saved CV and cover letter are shown below
                {Number.isFinite(item.tailoredAt)
                  ? ` · tailored ${timeAgo(item.tailoredAt as number)}`
                  : "."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onRewrite(item)}
              disabled={tailoring}
              className="shrink-0 rounded-md border border-good/40 px-3 py-1.5 font-mono text-[11px] text-good transition hover:bg-good/10 disabled:cursor-wait disabled:opacity-60"
            >
              {tailoring ? "Rewriting…" : "Rewrite CV again"}
            </button>
          </div>

          {/* Tabs */}
          <div className="mt-4 flex gap-1 rounded-lg border border-line bg-ink p-1">
            <TabBtn active={tab === "cv"} onClick={() => setTab("cv")}>
              Tailored CV
            </TabBtn>
            <TabBtn active={tab === "letter"} onClick={() => setTab("letter")}>
              Cover letter
            </TabBtn>
          </div>

          <div className="mt-3">
            <div className="mb-2 flex justify-end gap-3">
              {tab === "letter" && (
                <button
                  onClick={() => onDownloadLetter(item)}
                  disabled={busy === `letter:${job.id}`}
                  className="font-mono text-xs text-soft transition hover:text-beacon disabled:opacity-50"
                >
                  {busy === `letter:${job.id}` ? "Preparing…" : `Download (${formatLabel})`}
                </button>
              )}
              <button
                onClick={() =>
                  copy(
                    tab === "cv" ? serializeCVText(profile, analysis.tailoredCV) : analysis.coverLetter,
                    tab
                  )
                }
                className="font-mono text-xs text-soft transition hover:text-beacon"
              >
                {copied === tab ? "Copied ✓" : "Copy"}
              </button>
            </div>
            <A4DocumentPreview
              variant={tab === "cv" ? "cv" : "cover-letter"}
              profile={profile}
              job={job}
              analysis={analysis}
            />
            <div className="d-none scroll-thin max-h-[420px] overflow-y-auto rounded-lg border border-line bg-ink p-4 text-sm leading-relaxed text-bright/90">
              {tab === "cv" ? (
                <TailoredCVPreview cv={analysis.tailoredCV} />
              ) : (
                <p className="whitespace-pre-wrap">{analysis.coverLetter}</p>
              )}
            </div>
          </div>

          {analysis.auditTrail.length > 0 && (
            <details className="mt-4 rounded-lg border border-line bg-ink/60 p-3">
              <summary className="cursor-pointer font-mono text-[10px] uppercase tracking-[0.15em] text-soft">
                Audit trail ({analysis.auditTrail.length})
              </summary>
              <ul className="mt-2 space-y-2">
                {analysis.auditTrail.map((e, i) => (
                  <li key={i} className="text-sm text-soft">
                    <span className="text-bright/90">{e.statement}</span>
                    <span className="block font-mono text-xs text-soft/60">→ {e.source}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}

          <button
            onClick={() => onApply(item)}
            className="mt-4 inline-block rounded-lg bg-beacon px-5 py-2.5 text-sm font-medium text-ink transition hover:brightness-105"
          >
            Apply with this CV ↗
          </button>
          <p className="mt-2 font-mono text-[10px] text-soft/60">
            Download your tailored resume, cover letter ({formatLabel}), and open the job posting.
          </p>
        </div>
      )}
      {actionError && <p className="mt-2 text-xs text-weak">{actionError}</p>}
    </div>
  );
}
