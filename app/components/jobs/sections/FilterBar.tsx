"use client";

import { useJobList, useProfile } from "@/app/components/jobs/JobsContext";
import { jobBoardLinks } from "@/lib/data/jobBoards";
import { RefreshIcon, SearchIcon } from "@/app/components/jobs/icons";
import { DATE_OPTIONS } from "@/lib/data/datePosted";
import { timeAgo } from "@/lib/jobs/format";
import { effectiveMaxAgeDays } from "@/lib/settings/searchRules";

export function FilterBar() {
  const { profile } = useProfile();
  const { applyPendingList, domainOptions, fetchedAt, fieldFilter, keyword, keywordSearchOpen, linkedinOnly, pendingList, postedFilter, recommendedOnly, rules, runSearch, sampleNote, searching, setKeyword, setKeywordSearchOpen, setPage, setPostedFilter, submitKeywordSearch, titleFilter, titleOptions, toggleLinkedInJobs, toggleRecommendedOnly, updateFieldFilter, updateTitleFilter } = useJobList();
  const boardLinks = jobBoardLinks(rules);
  return (
    <>
      {/* Compact search + filters command bar */}
      <section className="mb-5">
        <div
          className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface/70 p-2 xl:flex-nowrap"
          data-testid="jobs-filter-grid"
        >
          {keywordSearchOpen ? (
            <div className="flex h-11 w-full min-w-0 items-center gap-2 rounded-lg border border-beacon/60 bg-ink px-2.5 sm:w-[300px] sm:shrink-0">
              <SearchIcon />
              <input
                autoFocus
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") submitKeywordSearch();
                  if (event.key === "Escape") setKeywordSearchOpen(false);
                }}
                placeholder="Engineering, Finance…"
                aria-label="Search jobs by keyword"
                className="min-w-0 flex-1 bg-transparent text-sm text-bright outline-none placeholder:text-soft/45"
              />
              <button
                type="button"
                onClick={submitKeywordSearch}
                disabled={searching}
                className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-beacon text-ink transition hover:brightness-105 disabled:opacity-50"
                aria-label="Find matching jobs"
                title="Find matching jobs"
              >
                <SearchIcon />
              </button>
              <button
                type="button"
                onClick={() => setKeywordSearchOpen(false)}
                className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-soft transition hover:bg-raised hover:text-bright"
                aria-label="Close keyword search"
                title="Close"
              >
                ×
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setKeywordSearchOpen(true)}
              className="relative grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-line bg-ink text-soft transition hover:border-beacon/60 hover:text-beacon"
              aria-label="Search jobs by keyword"
              aria-expanded="false"
              title={keyword ? `Keyword: ${keyword}` : "Search by keyword"}
            >
              <SearchIcon />
              {keyword && (
                <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-beacon" />
              )}
            </button>
          )}

          <label className="min-w-[145px] flex-1 sm:flex-none">
            <span className="sr-only">Title</span>
            <select
              value={titleFilter}
              onChange={(event) => updateTitleFilter(event.target.value)}
              className="h-11 w-full rounded-lg border border-line bg-ink px-3 text-sm text-bright outline-none transition focus:border-beacon/70 sm:w-[165px]"
              aria-label="Filter by title"
              title="Filter by title"
            >
              {[{ value: "all", label: "All titles" }, ...titleOptions.map((title) => ({ value: title, label: title }))].map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>

          <label className="min-w-[145px] flex-1 sm:flex-none">
            <span className="sr-only">Field</span>
            <select
              value={fieldFilter}
              onChange={(event) => updateFieldFilter(event.target.value)}
              className="h-11 w-full rounded-lg border border-line bg-ink px-3 text-sm text-bright outline-none transition focus:border-beacon/70 sm:w-[165px]"
              aria-label="Filter by field"
              title="Filter by field"
            >
              {[{ value: "all", label: "All fields" }, ...domainOptions.map((domain) => ({ value: domain, label: domain }))].map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>

          <label className="min-w-[145px] flex-1 sm:flex-none">
            <span className="sr-only">Date posted</span>
            <select
              value={String(postedFilter)}
              onChange={(event) => { setPostedFilter(event.target.value === "all" ? "all" : Number(event.target.value)); setPage(1); }}
              className="h-11 w-full rounded-lg border border-line bg-ink px-3 text-sm text-bright outline-none transition focus:border-beacon/70 sm:w-[150px]"
              aria-label="Filter by date posted"
              title="Filter by date posted"
              data-testid="date-posted-filter"
            >
              <option value="all">Any date</option>
              {DATE_OPTIONS.filter((o) => o.days < effectiveMaxAgeDays(rules)).map((o) => (
                <option key={o.days} value={o.days}>{o.label}</option>
              ))}
            </select>
          </label>

          <div className="flex h-11 min-w-[170px] shrink-0 items-center justify-between gap-3 rounded-lg border border-line bg-ink px-3">
            <span className="text-sm font-medium leading-tight text-bright">
              Recommended only
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={recommendedOnly}
              aria-label="Recommended jobs only"
              data-testid="recommended-jobs-toggle"
              onClick={toggleRecommendedOnly}
              className={`relative h-6 w-10 shrink-0 rounded-full border transition ${
                recommendedOnly ? "border-good bg-good" : "border-line bg-raised"
              }`}
            >
              <span
                className={`absolute left-0 top-[3px] h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                  recommendedOnly ? "translate-x-[19px]" : "translate-x-[3px]"
                }`}
              />
            </button>
          </div>

          <div className="flex h-11 min-w-[174px] shrink-0 items-center justify-between gap-3 rounded-lg border border-line bg-ink px-3">
            <span className="min-w-0">
              <span className="block text-sm font-medium leading-tight text-bright">LinkedIn only</span>
              <span className="block font-mono text-[9px] leading-tight text-soft/55">Past 30 days</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={linkedinOnly}
              aria-label="LinkedIn jobs only"
              data-testid="linkedin-jobs-toggle"
              disabled={searching}
              onClick={toggleLinkedInJobs}
              className={`relative h-6 w-10 shrink-0 rounded-full border transition ${
                linkedinOnly ? "border-[#0a66c2] bg-[#0a66c2]" : "border-line bg-raised"
              } disabled:cursor-not-allowed disabled:opacity-50`}
            >
              <span
                className={`absolute left-0 top-[3px] h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                  linkedinOnly ? "translate-x-[19px]" : "translate-x-[3px]"
                }`}
              />
            </button>
          </div>

          <div
            className="min-w-[180px] flex-1 truncate px-1 font-mono text-[11px] text-soft/70"
            title={sampleNote || undefined}
          >
            {searching ? (
              <span className="inline-flex items-center gap-2 text-soft">
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-beacon/25 border-t-beacon" />
                {linkedinOnly ? "Syncing LinkedIn…" : "Searching jobs…"}
              </span>
            ) : (
              <>
                {fetchedAt
                  ? `${linkedinOnly ? "Last synced" : "Updated"} ${timeAgo(fetchedAt)}`
                  : "Ready"}
                {sampleNote ? ` · ${sampleNote}` : ""}
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => (pendingList ? applyPendingList() : runSearch(profile, linkedinOnly, true))}
            disabled={searching}
            className="relative inline-flex h-11 shrink-0 items-center gap-2 rounded-lg border border-line bg-ink px-3.5 text-sm text-soft transition hover:border-beacon/60 hover:text-beacon disabled:opacity-50"
            title={
              pendingList
                ? `${pendingList.newCount} new ${pendingList.newCount === 1 ? "job" : "jobs"} found — click to show ${pendingList.newCount === 1 ? "it" : "them"}`
                : "Refresh listings"
            }
          >
            <RefreshIcon />
            <span className="hidden xl:inline">Refresh</span>
            {pendingList && (
              <span
                data-testid="new-jobs-badge"
                className="absolute -right-2 -top-2 rounded-full bg-beacon px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-ink"
              >
                {pendingList.newCount} new
              </span>
            )}
          </button>
        </div>
        {boardLinks.length > 0 && (
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-soft/70">
            <span>Not crawled — open the same search:</span>
            {boardLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-beacon hover:underline"
              >
                {link.label} ↗
              </a>
            ))}
          </p>
        )}
      </section>
    </>
  );
}
