"use client";

import SectionBoundary from "@/app/components/SectionBoundary";
import { DetailPanel } from "./DetailPanel";
import { JobListPanel } from "./JobListPanel";

// The job list on the left and the selected job's tailoring panel on the right.
// A crash inside either is contained to this block.
export function ResultsSection() {
  return (
    <SectionBoundary label="job list">
      <section className="grid gap-5 lg:grid-cols-[minmax(0,40fr)_minmax(0,60fr)]">
        <JobListPanel />
        <DetailPanel />
      </section>
    </SectionBoundary>
  );
}
