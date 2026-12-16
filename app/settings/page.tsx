"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import AccountButton from "@/app/components/AccountButton";
import MultiSelect from "@/app/components/MultiSelect";
import Toast from "@/app/components/Toast";
import { dateOptionsFor } from "@/lib/data/datePosted";
import { COUNTRIES, EXCLUDE_SUGGESTIONS, FIELD_SUGGESTIONS, PLACES, TITLE_SUGGESTIONS } from "@/lib/data/suggestions";
import { CLAUDE_MODELS } from "@/lib/settings/models";
import type { SettingsDto } from "@/lib/settings/service";
import type { SearchRules } from "@/lib/settings/searchRules";

const card = "mb-6 rounded-xl border border-line bg-surface/70 p-5";
const input =
  "h-11 w-full rounded-lg border border-line bg-ink px-3 text-sm text-bright outline-none transition placeholder:text-soft/45 focus:border-beacon/70";
const button =
  "rounded-lg border border-line bg-raised px-3.5 py-2 text-sm text-soft transition hover:border-beacon/60 hover:text-bright disabled:opacity-50";

export default function SettingsPage() {
  const [data, setData] = useState<SettingsDto | null>(null);
  const [rules, setRules] = useState<SearchRules | null>(null);
  const [linkedin, setLinkedin] = useState(false);
  const [model, setModel] = useState<string>(CLAUDE_MODELS[0]);
  const [newKey, setNewKey] = useState("");
  const [empName, setEmpName] = useState("");
  const [empUrl, setEmpUrl] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const apply = useCallback((s: SettingsDto) => {
    setData(s);
    setRules(s.searchRules);
    setLinkedin(s.linkedinEnabled);
    setModel(s.claudeModel);
  }, []);

  useEffect(() => {
    fetch("/api/settings")
      .then(async (r) => (r.ok ? apply(await r.json()) : setMsg({ ok: false, text: "Could not load settings." })))
      .catch(() => setMsg({ ok: false, text: "Could not load settings." }));
  }, [apply]);

  async function call(url: string, init: RequestInit, okText: string) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch(url, { ...init, headers: { "content-type": "application/json" } });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMsg({ ok: false, text: typeof body.error === "string" ? body.error : "Something went wrong." });
        return null;
      }
      setMsg({ ok: true, text: okText });
      return body;
    } catch {
      setMsg({ ok: false, text: "Could not reach the server." });
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function save(extra: Record<string, unknown> = {}) {
    const body = await call(
      "/api/settings",
      { method: "PUT", body: JSON.stringify({ searchRules: rules, linkedinEnabled: linkedin, claudeModel: model, ...extra }) },
      "Saved.",
    );
    if (body) { apply(body); setNewKey(""); }
  }

  async function addEmployer() {
    const e = await call("/api/settings/employers", { method: "POST", body: JSON.stringify({ name: empName, url: empUrl }) }, "Employer added.");
    if (e && data) {
      setEmpName(""); setEmpUrl("");
      setData({ ...data, employers: [...data.employers.filter((x) => x.id !== e.id), e].sort((a, b) => a.name.localeCompare(b.name)) });
    }
  }

  async function removeEmployer(id: number) {
    const body = await call(`/api/settings/employers?id=${id}`, { method: "DELETE" }, "Employer removed.");
    if (body && data) setData({ ...data, employers: data.employers.filter((x) => x.id !== id) });
  }

  async function eraseAll() {
    const typed = window.prompt('This permanently erases your settings, employers and saved Claude key. Type DELETE to confirm.');
    if (typed === null) return;
    const body = await call("/api/account", { method: "DELETE", body: JSON.stringify({ confirm: typed }) }, "Your data was erased.");
    if (body) window.location.href = "/";
  }

  return (
    <main className="mx-auto max-w-7xl px-5 pb-24">
      <header className="flex items-center justify-between py-6">
        <Link href="/" className="flex items-center gap-1" aria-label="Back to JobHunter">
          <span className="h-2.5 w-2.5 rounded-full bg-beacon" />
          <span className="font-display text-lg font-semibold tracking-tight text-bright">Job<span className="text-beacon">Hunter</span></span>
        </Link>
        <div className="flex gap-2">
          <Link href="/" className={button}>← Back</Link>
          <Link href="/profile" className={button}>Profile & CV</Link>
          <AccountButton />
        </div>
      </header>

      <h1 className="mb-6 font-display text-3xl font-semibold tracking-tight text-bright">Settings</h1>

      <Toast message={msg} onClose={() => setMsg(null)} />

      {!rules || !data ? (
        <p className="text-soft">Loading…</p>
      ) : (
        <>
          <div className="grid items-start gap-x-6 lg:grid-cols-2">
          <section className={card}>
            <h2 className="mb-4 font-display text-xl text-bright">Search rules</h2>
            <MultiSelect label="Countries" hint="Jobs are listed only for these countries. Nothing is listed until you choose at least one." values={rules.countries} onChange={(countries) => setRules({ ...rules, countries })} options={COUNTRIES} allowCustom={false} placeholder="Search a country, e.g. Malaysia, Thailand" />
            <label className="mb-5 flex items-start gap-2 text-sm text-bright">
              <input type="checkbox" className="mt-1" checked={rules.worldwide} onChange={(e) => setRules({ ...rules, worldwide: e.target.checked })} />
              <span>
                Worldwide
                <span className="block text-xs text-soft/70">Ignore countries: show the most relevant jobs from the past 14 days, everywhere.</span>
              </span>
            </label>
            <MultiSelect label="Extra cities or regions" hint="Optional. Add a city or region on top of your countries." values={rules.locations} onChange={(locations) => setRules({ ...rules, locations })} options={PLACES} placeholder="Search or type, e.g. Abu Dhabi, London, Karachi" />
            <label className="mb-5 flex items-center gap-2 text-sm text-bright">
              <input type="checkbox" checked={rules.includeRemote} onChange={(e) => setRules({ ...rules, includeRemote: e.target.checked })} />
              Include remote jobs
            </label>
            <MultiSelect label="Job titles" hint="Keep jobs whose title contains any of these. Leave empty for every title." values={rules.titles} onChange={(titles) => setRules({ ...rules, titles })} options={TITLE_SUGGESTIONS} placeholder="Search or type, e.g. Manager, Head of, Engineer" />
            <p className="-mt-3 mb-3 text-xs text-soft/70">
              We handle spelling for you: Front-End, Frontend and Front End all match, and Sr. = Senior.
            </p>
            <label className="mb-5 flex items-start gap-2 text-sm text-bright">
              <input type="checkbox" className="mt-1" checked={rules.similarRoles} onChange={(e) => setRules({ ...rules, similarRoles: e.target.checked })} />
              <span>
                Treat Developer, Engineer and Programmer as the same
                <span className="block text-xs text-soft/70">&quot;Frontend Developer&quot; will also find &quot;Front-End Engineer&quot;.</span>
              </span>
            </label>
            <MultiSelect label="Exclude words" hint="Remove jobs whose title contains any of these." values={rules.excludeWords} onChange={(excludeWords) => setRules({ ...rules, excludeWords })} options={EXCLUDE_SUGGESTIONS} placeholder="Search or type, e.g. Intern, Assistant" />
            <MultiSelect label="Fields / industries" hint="Used for the Fields filter on the jobs page." values={rules.fields} onChange={(fields) => setRules({ ...rules, fields })} options={FIELD_SUGGESTIONS} placeholder="Search or type, e.g. Banking, Energy, Healthcare" />
            <label className="block text-sm text-bright">
              Date posted
              <span className="mb-1 block text-xs text-soft/70">Only show jobs posted within this time. On the jobs page you can narrow it further.</span>
              <select className={`${input} mt-1`} value={rules.maxAgeDays} onChange={(e) => setRules({ ...rules, maxAgeDays: Number(e.target.value) })}>
                {dateOptionsFor(rules.maxAgeDays).map((o) => <option key={o.days} value={o.days}>{o.label}</option>)}
              </select>
            </label>
          </section>

          <div>
          <section className={card}>
            <h2 className="mb-1 font-display text-xl text-bright">Employers</h2>
            <p className="mb-2 text-xs text-soft/70">Paste a career-site address. Supported: Lever, Greenhouse, SmartRecruiters, Workday, Oracle, Workable.</p>
            <p className="mb-4 text-xs text-soft/70">
              There is no built-in employer list. The employers here are the ones you add: their jobs are read straight from
              each company&apos;s own career site, saved, and shared with everyone who adds the same employer. LinkedIn is a
              separate source (the checkbox below). JobStreet and Indeed block crawling, so they only appear as links.
            </p>
            <ul className="mb-4 space-y-2">
              {data.employers.map((e) => (
                <li key={e.id} className="flex items-center justify-between rounded-lg border border-line bg-raised px-3 py-2 text-sm text-bright">
                  <span>{e.name} <span className="text-soft/60">· {e.platform}</span></span>
                  <button className="text-soft hover:text-bright" onClick={() => removeEmployer(e.id)} disabled={busy}>Remove</button>
                </li>
              ))}
              {!data.employers.length && <li className="text-sm text-soft/70">No employers yet.</li>}
            </ul>
            <div className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
              <input className={input} name="employer-name" autoComplete="off" placeholder="Employer name" value={empName} onChange={(e) => setEmpName(e.target.value)} />
              <input className={input} name="career-url" type="url" autoComplete="off" placeholder="https://jobs.lever.co/company" value={empUrl} onChange={(e) => setEmpUrl(e.target.value)} />
              <button className={button} onClick={addEmployer} disabled={busy || !empName || !empUrl}>Add</button>
            </div>
            <label className="mt-5 flex items-start gap-2 text-sm text-bright">
              <input type="checkbox" className="mt-1" checked={linkedin} onChange={(e) => setLinkedin(e.target.checked)} />
              <span>
                Also search LinkedIn
                <span className="block text-xs text-soft/70">Reads LinkedIn&apos;s public search for your titles and countries, every few hours. LinkedIn&apos;s terms restrict automated access, so this is optional and at your own risk.</span>
              </span>
            </label>
          </section>

          <section className={card}>
            <h2 className="mb-1 font-display text-xl text-bright">Claude</h2>
            <p className="mb-4 text-xs text-soft/70">Tailoring uses your own Claude API key. It is stored encrypted and never shown again.</p>
            <div className="mb-3 text-sm text-bright">
              Current key: {data.claudeKeyMasked ? <code>{data.claudeKeyMasked}</code> : <span className="text-soft/70">none</span>}
              {data.claudeKeyMasked && <button className="ml-3 text-soft hover:text-bright" onClick={() => save({ claudeKey: null })} disabled={busy}>Remove</button>}
            </div>
            <input className={`${input} mb-3`} name="claude-api-key" type="password" autoComplete="new-password" data-lpignore="true" placeholder="sk-ant-… (paste to replace)" value={newKey} onChange={(e) => setNewKey(e.target.value)} />
            <label className="block text-sm text-bright">
              Model
              <select className={`${input} mt-1`} value={model} onChange={(e) => setModel(e.target.value)}>
                {CLAUDE_MODELS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
          </section>
          </div>
          </div>

          <div className="mb-10 flex gap-3">
            <button className={`${button} border-beacon/60 text-bright`} onClick={() => save(newKey.trim() ? { claudeKey: newKey.trim() } : {})} disabled={busy}>
              {busy ? "Saving…" : "Save settings"}
            </button>
          </div>

          <section className={`${card} border-red-500/30`}>
            <h2 className="mb-1 font-display text-xl text-bright">Your data</h2>
            <p className="mb-3 text-xs text-soft/70">Erase everything we store for you: settings, employers and your Claude key.</p>
            <button className="rounded-lg border border-red-500/50 px-3.5 py-2 text-sm text-red-300 hover:bg-red-500/10" onClick={eraseAll} disabled={busy}>Erase my data</button>
          </section>
        </>
      )}
    </main>
  );
}
