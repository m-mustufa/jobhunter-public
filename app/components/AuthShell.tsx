import Link from "next/link";
import type { ReactNode } from "react";

const POINTS = [
  { title: "Your own job list", text: "Pick your cities, titles and employers once. We keep watching their career sites for you." },
  { title: "A CV tailored to each role", text: "Claude rewrites your CV and cover letter for the job, using only what is true about you." },
  { title: "Your key, your data", text: "You use your own Claude API key. Everything is private to your account and can be erased any time." },
];

/** Two-panel layout for sign-in and sign-up: brand on the left (large screens), the form on the right. */
export default function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden border-r border-line bg-surface lg:flex lg:flex-col lg:justify-between lg:p-14">
        <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-beacon/10 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 right-0 h-96 w-96 rounded-full bg-sky-500/10 blur-3xl" />

        <Link href="/" className="relative flex items-center gap-2 font-display text-2xl font-semibold text-bright">
          <span className="h-3 w-3 rounded-full bg-beacon" />
          <span>Job<span className="text-beacon">Hunter</span></span>
        </Link>

        <div className="relative max-w-lg">
          <h1 className="font-display text-4xl font-semibold leading-tight tracking-tight text-bright">
            Find the right jobs. Apply with a CV made for each one.
          </h1>
          <ul className="mt-10 space-y-6">
            {POINTS.map((p) => (
              <li key={p.title} className="flex gap-4">
                <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-beacon/40 bg-beacon/10 text-xs text-beacon">✓</span>
                <div>
                  <p className="font-medium text-bright">{p.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-soft">{p.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-soft">Job postings come from employers' own career sites.</p>
      </aside>

      <section className="flex min-h-screen flex-col items-center justify-center bg-ink px-6 py-10">
        <Link href="/" className="mb-8 flex items-center gap-2 font-display text-2xl font-semibold text-bright lg:hidden">
          <span className="h-3 w-3 rounded-full bg-beacon" />
          <span>Job<span className="text-beacon">Hunter</span></span>
        </Link>
        {children}
        <p className="mt-8 text-xs text-soft">
          By continuing you agree to the{" "}
          <Link href="/terms" className="text-bright underline-offset-2 hover:underline">Terms</Link> and{" "}
          <Link href="/privacy" className="text-bright underline-offset-2 hover:underline">Privacy policy</Link>.
        </p>
      </section>
    </main>
  );
}
