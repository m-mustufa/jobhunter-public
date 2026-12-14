// The "posted within" choices, the same on the jobs page and in Settings.
export const DATE_OPTIONS = [
  { days: 1, label: "Past 24 hours" },
  { days: 7, label: "Past week" },
  { days: 14, label: "Past 2 weeks" },
  { days: 30, label: "Past month" },
] as const;

export function dateLabel(days: number): string {
  return DATE_OPTIONS.find((o) => o.days === days)?.label ?? `Past ${days} days`;
}

/** Settings choices: the presets, plus the user's current value if it is not one of them. */
export function dateOptionsFor(current: number): Array<{ days: number; label: string }> {
  const list: Array<{ days: number; label: string }> = [...DATE_OPTIONS];
  if (!list.some((o) => o.days === current)) {
    list.push({ days: current, label: dateLabel(current) });
    list.sort((a, b) => a.days - b.days);
  }
  return list;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Whether a job was posted within `days`. Some sources give only a date (no time), which counts as
 * the whole day, so "Past 24 hours" keeps a job posted today or yesterday rather than losing it by the hour.
 * A job with no date falls back to when we first saw it.
 */
export function postedWithin(postedAt: string | null, firstSeenAt: number | undefined, days: number, now = Date.now()): boolean {
  const parsed = postedAt ? Date.parse(postedAt) : NaN;
  const when = Number.isFinite(parsed) ? parsed : firstSeenAt;
  if (!when) return true; // no date at all: do not hide it
  const dateOnly = postedAt !== null && DATE_ONLY.test(postedAt);
  const allowance = dateOnly ? 86_400_000 : 0;
  return when >= now - days * 86_400_000 - allowance;
}
