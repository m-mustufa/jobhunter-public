"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import MultiSelect from "@/app/components/MultiSelect";
import Toast from "@/app/components/Toast";
import { COUNTRIES, FIELD_SUGGESTIONS, TITLE_SUGGESTIONS } from "@/lib/data/suggestions";
import type { SettingsDto } from "@/lib/settings/service";
import { DEFAULT_SEARCH_RULES, type SearchRules } from "@/lib/settings/searchRules";

const STEPS = ["Countries", "Roles", "Claude key"] as const;
const button =
  "rounded-lg border border-line bg-raised px-4 py-2.5 text-sm text-soft transition hover:border-beacon/60 hover:text-bright disabled:opacity-50";
const primary =
  "rounded-lg bg-beacon px-5 py-2.5 text-sm font-semibold text-ink transition hover:opacity-90 disabled:opacity-50";

/** Short first-run setup: countries, then roles, then (optionally) the user's own Claude key. */
export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [rules, setRules] = useState<SearchRules>(DEFAULT_SEARCH_RULES);
  const [claudeKey, setClaudeKey] = useState("");
  const [linkedin, setLinkedin] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/settings")
      .then(async (r) => {
        if (r.ok) {
          const s = (await r.json()) as SettingsDto;
          setRules(s.searchRules);
          setLinkedin(s.linkedinEnabled);
        }
        else setMsg({ ok: false, text: "Could not load your settings." });
      })
      .catch(() => setMsg({ ok: false, text: "Could not load your settings." }))
      .finally(() => setLoaded(true));
  }, []);

  async function finish() {
    setBusy(true);
    setMsg(null);
    try {
      const body: Record<string, unknown> = { searchRules: rules, linkedinEnabled: linkedin };
      if (claudeKey.trim()) body.claudeKey = claudeKey.trim();
      const r = await fetch("/api/settings", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMsg({ ok: false, text: typeof data.error === "string" ? data.error : "Could not save. Please try again." });
        return;
      }
      router.push("/");
    } catch {
      setMsg({ ok: false, text: "Could not reach the server." });
    } finally {
      setBusy(false);
    }
  }

  const last = step === STEPS.length - 1;
  const canContinue = step !== 0 || rules.countries.length > 0;

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col px-5 py-8">
      <Toast message={msg} onClose={() => setMsg(null)} />
      <Link href="/" className="mb-8 flex items-center gap-2 font-display text-xl font-semibold text-bright">
        <span className="h-2.5 w-2.5 rounded-full bg-beacon" />
        <span>Job<span className="text-beacon">Hunter</span></span>
      </Link>

      <ol className="mb-6 flex items-center gap-2 text-xs" aria-label="Progress">
        {STEPS.map((name, i) => (
          <li key={name} className="flex items-center gap-2">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full border text-[11px] ${
                i <= step ? "border-beacon bg-beacon/15 text-beacon" : "border-line text-soft/60"
              }`}
            >
              {i + 1}
            </span>
            <span className={i === step ? "text-bright" : "text-soft/60"}>{name}</span>
            {i < STEPS.length - 1 && <span className="mx-1 h-px w-6 bg-line" />}
          </li>
        ))}
      </ol>

      <section className="rounded-xl border border-line bg-surface/70 p-6">
        {!loaded ? (
          <p className="text-soft">Loading…</p>
        ) : step === 0 ? (
          <>
            <h1 className="mb-1 font-display text-2xl text-bright">Where do you want to work?</h1>
            <p className="mb-5 text-sm text-soft">Choose one or more countries. We list jobs only from these. You can change this later in Settings.</p>
            <MultiSelect label="Countries" values={rules.countries} onChange={(countries) => setRules({ ...rules, countries })} options={COUNTRIES} allowCustom={false} placeholder="Search a country, e.g. Malaysia, Thailand" />
            <label className="flex items-center gap-2 text-sm text-bright">
              <input type="checkbox" checked={rules.includeRemote} onChange={(e) => setRules({ ...rules, includeRemote: e.target.checked })} />
              Include remote jobs
            </label>
          </>
        ) : step === 1 ? (
          <>
            <h1 className="mb-1 font-display text-2xl text-bright">What kind of work?</h1>
            <p className="mb-5 text-sm text-soft">Job titles you want. Leave this empty to see every title. Spelling variants like Front-End and Frontend are handled for you.</p>
            <MultiSelect label="Job titles" values={rules.titles} onChange={(titles) => setRules({ ...rules, titles })} options={TITLE_SUGGESTIONS} placeholder="Search or type, e.g. Frontend Developer" />
            <label className="mb-1 flex items-start gap-2 text-sm text-bright">
              <input type="checkbox" className="mt-1" checked={linkedin} onChange={(e) => setLinkedin(e.target.checked)} />
              <span>
                Also search LinkedIn
                <span className="block text-xs text-soft/70">Reads LinkedIn&apos;s public search for these titles in your countries, every few hours. LinkedIn&apos;s terms restrict automated access, so this is optional and at your own risk.</span>
              </span>
            </label>
            <MultiSelect label="Fields / industries (optional)" values={rules.fields} onChange={(fields) => setRules({ ...rules, fields })} options={FIELD_SUGGESTIONS} placeholder="Search or type, e.g. Banking, Healthcare" />
          </>
        ) : (
          <>
            <h1 className="mb-1 font-display text-2xl text-bright">Your Claude key (optional)</h1>
            <p className="mb-5 text-sm text-soft">
              Tailoring a CV uses your own Claude API key. It is stored encrypted and never shown again. You can skip this and add it later in Settings.
            </p>
            <input
              className="h-11 w-full rounded-lg border border-line bg-ink px-3 text-sm text-bright outline-none transition placeholder:text-soft/45 focus:border-beacon/70"
              name="claude-api-key"
              type="password"
              autoComplete="new-password"
              data-lpignore="true"
              placeholder="sk-ant-…"
              value={claudeKey}
              onChange={(e) => setClaudeKey(e.target.value)}
            />
          </>
        )}
      </section>

      <div className="mt-5 flex items-center justify-between">
        <button type="button" className={button} onClick={() => setStep(step - 1)} disabled={step === 0 || busy}>
          Back
        </button>
        {last ? (
          <button type="button" className={primary} onClick={finish} disabled={busy || !loaded}>
            {busy ? "Saving…" : claudeKey.trim() ? "Finish" : "Skip and finish"}
          </button>
        ) : (
          <button type="button" className={primary} onClick={() => setStep(step + 1)} disabled={!loaded || !canContinue}>
            Continue
          </button>
        )}
      </div>
    </main>
  );
}
