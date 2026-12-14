import { formatPostedTime } from "@/lib/jobs/format";
import { BatchItem } from "@/lib/types";

export function JobCard({
  item,
  active,
  recommended,
  onSelect,
}: {
  item: BatchItem;
  active: boolean;
  recommended: boolean;
  onSelect: () => void;
}) {
  const { job, analysis } = item;
  return (
    <article
      onClick={onSelect}
      className={`cursor-pointer rounded-xl border bg-surface p-4 transition ${
        active ? "border-beacon shadow-[0_0_0_1px_rgba(242,177,60,0.5)]" : "border-line hover:border-line/80"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display font-semibold leading-snug text-bright">
            {job.title}
          </h3>
          <p className="mt-0.5 text-sm text-soft">
            {job.company}
            {job.location ? ` · ${job.location}` : ""}
          </p>
        </div>
      </div>

      {(recommended || analysis || job.salary) && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {recommended && (
            <span className="rounded-md border border-good/35 bg-good/10 px-2 py-0.5 font-mono text-xs text-good">
              Recommended
            </span>
          )}
          {analysis && (
            <span className="rounded-md border border-good/30 bg-good/10 px-2 py-0.5 font-mono text-xs text-good">
              CV tailored
            </span>
          )}
          {job.salary && (
            <span className="rounded-md border border-good/30 bg-good/10 px-2 py-0.5 font-mono text-xs text-good">
              {job.salary}
            </span>
          )}
        </div>
      )}

      {(job.source || job.postedAt || job.applyLink) && (
        <div
          className={`${recommended || analysis || job.salary ? "mt-2" : "mt-3"} flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-soft/70`}
          data-testid="job-card-meta"
        >
          {job.source && <span>{job.source}</span>}
          {job.postedAt && (
            <>
              {job.source && <span aria-hidden="true">·</span>}
              <span>Posted {formatPostedTime(job.postedAt)}</span>
            </>
          )}
          {job.applyLink && (
            <>
              {(job.source || job.postedAt) && <span aria-hidden="true">·</span>}
              <a
                href={job.applyLink}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="text-beacon/80 underline-offset-4 transition hover:text-bright hover:underline"
              >
                View posting ↗
              </a>
            </>
          )}
        </div>
      )}
    </article>
  );
}
