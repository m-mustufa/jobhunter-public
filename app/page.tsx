"use client";

import { HomeShell } from "@/app/components/jobs/HomeShell";
import { JobsProvider } from "@/app/components/jobs/JobsContext";

export default function Home() {
  return (
    <JobsProvider>
      <HomeShell />
    </JobsProvider>
  );
}
