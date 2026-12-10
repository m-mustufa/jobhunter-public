"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

type Props = {
  label: string;
  hint?: string;
  values: string[];
  onChange: (values: string[]) => void;
  options: readonly string[];
  placeholder?: string;
  /** Let people add text that is not in the list (matching is on text, so this is fine). */
  allowCustom?: boolean;
};

const MAX_SHOWN = 50;

/** Small dependency-free multi-select: type to filter, click or Enter to add, Backspace to remove the last. */
export default function MultiSelect({ label, hint, values, onChange, options, placeholder, allowCustom = true }: Props) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();

  const chosen = useMemo(() => new Set(values.map((v) => v.toLowerCase())), [values]);
  const q = query.trim().toLowerCase();
  const matches = useMemo(() => {
    const rest = options.filter((o) => !chosen.has(o.toLowerCase()));
    const list = q ? rest.filter((o) => o.toLowerCase().includes(q)) : rest;
    // Names that start with the text come first.
    list.sort((a, b) => Number(!a.toLowerCase().startsWith(q)) - Number(!b.toLowerCase().startsWith(q)));
    return list.slice(0, MAX_SHOWN);
  }, [options, chosen, q]);
  const canAddCustom = allowCustom && q.length > 0 && !chosen.has(q) && !options.some((o) => o.toLowerCase() === q);
  const items = canAddCustom ? [...matches, query.trim()] : matches;

  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  function add(value: string) {
    const v = value.trim();
    if (v && !chosen.has(v.toLowerCase())) onChange([...values, v]);
    setQuery("");
    setActive(0);
  }

  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, items.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); if (open && items[active]) add(items[active]); }
    else if (e.key === "Escape") setOpen(false);
    else if (e.key === "Backspace" && !query && values.length) onChange(values.slice(0, -1));
  }

  return (
    <div className="mb-5" ref={box}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-bright">{label}</label>
      {hint && <p className="mb-2 text-xs text-soft/70">{hint}</p>}
      <div
        className="flex min-h-11 flex-wrap items-center gap-2 rounded-lg border border-line bg-ink px-2 py-1.5 focus-within:border-beacon/70"
        onClick={() => { document.getElementById(id)?.focus(); setOpen(true); }}
      >
        {values.map((v) => (
          <span key={v} className="flex items-center gap-1 rounded-full border border-line bg-raised px-2.5 py-0.5 text-sm text-bright">
            {v}
            <button type="button" aria-label={`Remove ${v}`} className="text-soft hover:text-bright"
              onClick={(e) => { e.stopPropagation(); onChange(values.filter((x) => x !== v)); }}>×</button>
          </span>
        ))}
        <input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          autoComplete="off"
          className="min-w-[8rem] flex-1 bg-transparent px-1 py-1 text-sm text-bright outline-none placeholder:text-soft/45"
          value={query}
          placeholder={values.length ? "" : placeholder}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKey}
        />
      </div>
      {open && items.length > 0 && (
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-multiselectable="true"
          className="relative z-10 mt-1 max-h-56 overflow-auto rounded-lg border border-line bg-surface py-1 shadow-xl"
        >
          {items.map((o, i) => (
            <li
              key={o}
              role="option"
              aria-selected={i === active}
              className={`cursor-pointer px-3 py-1.5 text-sm ${i === active ? "bg-raised text-bright" : "text-soft"}`}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => { e.preventDefault(); add(o); }}
            >
              {canAddCustom && i === items.length - 1 ? `Add “${o}”` : o}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
