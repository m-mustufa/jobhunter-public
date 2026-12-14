"use client";

import Link from "next/link";

export function SetupCard() {

  return (
    <>
        <section className="rounded-xl border border-line bg-surface/70 p-8 text-center" data-testid="setup-card">
          <h2 className="font-display text-2xl text-bright">Choose where you want to work</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-soft">
            Pick your countries and job titles first. Your job list stays empty until you do, so it only ever shows jobs you care about.
          </p>
          <Link href="/onboarding" className="mt-5 inline-block rounded-lg bg-beacon px-5 py-2.5 text-sm font-semibold text-ink transition hover:opacity-90">
            Set up my search
          </Link>
        </section>
    </>
  );
}
