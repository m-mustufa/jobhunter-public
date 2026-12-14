"use client";

import { useJobList } from "@/app/components/jobs/JobsContext";
import { describeRules } from "@/lib/settings/searchRules";

export function Hero() {
  const { rules } = useJobList();
  return (
    <>
      {/* Hero */}
      <section className="mb-5">
        <p className="mb-2 font-mono text-xs uppercase tracking-[0.2em] text-beacon/80">
          Live application agent
        </p>
        <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-bright sm:text-4xl">
          {describeRules(rules).headline}
        </h1>
        <p className="mt-3 max-w-l text-soft">{describeRules(rules).sub}</p>

      </section>
    </>
  );
}
