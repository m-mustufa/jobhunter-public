"use client";

import Link from "next/link";
import { JobCard } from "@/app/components/jobs/JobCard";
import { useJobList, useTailoring } from "@/app/components/jobs/JobsContext";
import { JobSkeleton, ListHint, Pagination } from "@/app/components/jobs/ListParts";

export function JobListPanel() {
  const { currentPage, filteredItems, items, linkedinOnly, listingsCleared, pageItems, recommendations, recommendedOnly, sampleNote, scoringPending, searched, searching, selectedId, setPage, setSelectedId, setTab, totalPages } = useJobList();
  const { setActionError } = useTailoring();
  return (
    <>
        <div className="space-y-3">
          {!searched && <ListHint />}

          {searched && !searching && !scoringPending && filteredItems.length === 0 && (
            <div className="rounded-xl border border-line bg-surface p-6 text-soft">
              {items.length === 0 && (sampleNote ?? "").includes("Add employers") ? (
                <div className="space-y-2">
                  <p className="text-bright">You are not following any employers yet.</p>
                  <p>
                    Add the career sites you want in{" "}
                    <Link href="/settings" className="text-beacon underline">Settings</Link>, then press Refresh.
                  </p>
                </div>
              ) : items.length === 0
                ? listingsCleared
                  ? "No saved listings. Click Refresh listings to fetch fresh jobs."
                : linkedinOnly
                  ? "No LinkedIn listings posted in the past 30 days came back. Try a different keyword, clear it, or switch back to all listings."
                  : "No listings posted in the past 30 days came back. Try a different keyword or clear it to search everything."
                : recommendedOnly
                  ? "No recommended vacancies match the current filters."
                  : "No vacancies match the current filters."}
            </div>
          )}
          {(searching || scoringPending) &&
            [0, 1, 2, 3, 4].map((i) => <JobSkeleton key={i} />)}
          {!searching &&
            !scoringPending &&
            pageItems.map((item) => (
              <JobCard
                key={item.job.id}
                item={item}
                active={selectedId === item.job.id}
                recommended={recommendations.get(item.job.id)?.recommended === true}
                onSelect={() => {
                  setSelectedId(item.job.id);
                  setTab("cv");
                  setActionError(null);
                }}
              />
            ))}

          {!searching && !scoringPending && filteredItems.length > 0 && (
            <Pagination
              page={currentPage}
              totalPages={totalPages}
              total={filteredItems.length}
              onChange={setPage}
            />
          )}
        </div>
    </>
  );
}
