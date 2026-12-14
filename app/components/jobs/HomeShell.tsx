"use client";

import { useRef } from "react";
import { LoadingOverlay, TailoringOverlay } from "./Overlays";
import { useJobList, useTailoring } from "./JobsContext";
import { useUiLock } from "./useUiLock";
import { ApplyFlow } from "./sections/ApplyFlow";
import { FilterBar } from "./sections/FilterBar";
import { Footer } from "./sections/Footer";
import { HomeHeader } from "./sections/HomeHeader";
import { Hero } from "./sections/Hero";
import { ResultsSection } from "./sections/ResultsSection";
import { SetupCard } from "./sections/SetupCard";

// The home page layout: overlays, header, hero, then either the setup card or
// the filters and results, then the modals and footer.
export function HomeShell() {
  const { searching, loadingKind, setupNeeded } = useJobList();
  const { tailoringBusy } = useTailoring();
  const pageRootRef = useRef<HTMLElement | null>(null);
  useUiLock(tailoringBusy || searching, pageRootRef);

  return (
    <>
      {tailoringBusy ? <TailoringOverlay /> : searching ? <LoadingOverlay kind={loadingKind} /> : null}
      <main ref={pageRootRef} className="w-full px-5 pb-24">
        <HomeHeader />
        <Hero />
        {setupNeeded ? (
          <SetupCard />
        ) : (
          <>
            <FilterBar />
            <ResultsSection />
          </>
        )}
        <ApplyFlow />
        <Footer />
      </main>
    </>
  );
}
