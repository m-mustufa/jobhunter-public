import { describe, expect, it } from "vitest";
import { dateLabel, dateOptionsFor, postedWithin } from "@/lib/data/datePosted";

const now = Date.parse("2026-12-14T12:00:00Z");
const hoursAgo = (h: number) => new Date(now - h * 3_600_000).toISOString();

describe("date posted", () => {
  it("labels the presets and any other number of days", () => {
    expect(dateLabel(1)).toBe("Past 24 hours");
    expect(dateLabel(14)).toBe("Past 2 weeks");
    expect(dateLabel(45)).toBe("Past 45 days");
  });
  it("keeps a custom stored value as an extra choice, in order", () => {
    expect(dateOptionsFor(7).map((o) => o.days)).toEqual([1, 7, 14, 30]);
    expect(dateOptionsFor(45).map((o) => o.days)).toEqual([1, 7, 14, 30, 45]);
    expect(dateOptionsFor(10).map((o) => o.days)).toEqual([1, 7, 10, 14, 30]);
  });
  it("filters by the exact time when the source gives one", () => {
    expect(postedWithin(hoursAgo(5), undefined, 1, now)).toBe(true);
    expect(postedWithin(hoursAgo(30), undefined, 1, now)).toBe(false);
    expect(postedWithin(hoursAgo(24 * 6), undefined, 7, now)).toBe(true);
    expect(postedWithin(hoursAgo(24 * 20), undefined, 14, now)).toBe(false);
  });
  it("treats a date without a time as the whole day", () => {
    expect(postedWithin("2026-12-13", undefined, 1, now)).toBe(true); // yesterday's date
    expect(postedWithin("2026-12-12", undefined, 1, now)).toBe(false);
    expect(postedWithin("2026-12-07", undefined, 7, now)).toBe(true);
  });
  it("uses when it was first seen if there is no date, and keeps jobs with neither", () => {
    expect(postedWithin(null, now - 3_600_000, 1, now)).toBe(true);
    expect(postedWithin(null, now - 5 * 86_400_000, 1, now)).toBe(false);
    expect(postedWithin(null, undefined, 1, now)).toBe(true);
  });
});
