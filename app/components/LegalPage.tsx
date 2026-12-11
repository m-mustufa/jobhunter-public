import Link from "next/link";
import type { ReactNode } from "react";

export default function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12 text-soft">
      <Link href="/" className="text-sm text-beacon hover:underline">← Back</Link>
      <h1 className="mt-4 font-display text-3xl font-semibold text-bright">{title}</h1>
      <p className="mt-1 text-xs">Last updated {updated}</p>
      <div className="mt-6 space-y-5 text-sm leading-relaxed [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-bright [&_li]:ml-5 [&_li]:list-disc [&_a]:text-beacon [&_a]:underline">
        {children}
      </div>
      <p className="mt-10 text-xs">
        <Link href="/privacy" className="hover:underline">Privacy</Link> · <Link href="/terms" className="hover:underline">Terms</Link>
      </p>
    </main>
  );
}
