import { TailoredCVContent } from "@/lib/types";

export function TailoredCVPreview({ cv }: { cv: TailoredCVContent }) {
  return (
    <div className="space-y-4">
      {cv.summary && (
        <details className="group rounded-lg border border-line bg-surface/40">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5 font-mono text-[10px] uppercase tracking-[0.15em] text-soft [&::-webkit-details-marker]:hidden">
            <span>Summary</span>
            <span
              className="text-sm leading-none transition-transform group-open:rotate-180"
              aria-hidden="true"
            >
             ⌄
            </span>
          </summary>
          <p className="px-3 pb-3">{cv.summary}</p>
        </details>
      )}
      {cv.skills.length > 0 && (
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.15em] text-soft">Core Skills</div>
          <p className="mt-1">{cv.skills.join(" · ")}</p>
        </div>
      )}
      {cv.experience.length > 0 && (
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.15em] text-soft">Experience</div>
          <div className="mt-1 space-y-3">
            {cv.experience.map((e, i) => (
              <div key={i}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium text-bright/90">
                    {[e.role, e.company].filter(Boolean).join(" — ")}
                  </span>
                  {e.dates && <span className="shrink-0 text-xs text-soft/70">{e.dates}</span>}
                </div>
                <ul className="mt-1 space-y-1">
                  {e.bullets.map((b, j) => (
                    <li key={j} className="flex gap-2">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-soft/70" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
      {cv.education.length > 0 && (
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.15em] text-soft">Education</div>
          <div className="mt-1 space-y-1">
            {cv.education.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
