import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 text-center">
      <h1 className="font-display text-2xl text-bright">Page not found</h1>
      <p className="mt-2 text-sm text-soft">That address does not exist.</p>
      <Link href="/" className="mt-6 rounded-lg bg-beacon px-5 py-2.5 text-sm font-semibold text-ink transition hover:opacity-90">
        Back to jobs
      </Link>
    </main>
  );
}
