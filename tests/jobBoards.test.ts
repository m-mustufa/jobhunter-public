import { describe, expect, it } from "vitest";
import { jobBoardLinks } from "@/lib/data/jobBoards";

describe("jobBoardLinks", () => {
  it("links each board only for chosen countries that have a site", () => {
    const links = jobBoardLinks({ countries: ["Malaysia", "Thailand"], titles: ["Frontend Developer", "QA"] });
    expect(links).toEqual([
      { label: "JobStreet Malaysia", href: "https://my.jobstreet.com/frontend-developer-jobs" },
      { label: "Indeed Malaysia", href: "https://malaysia.indeed.com/jobs?q=Frontend%20Developer" },
      { label: "Indeed Thailand", href: "https://th.indeed.com/jobs?q=Frontend%20Developer" },
    ]);
  });
  it("falls back to the general jobs page without a title", () => {
    const hrefs = jobBoardLinks({ countries: ["Malaysia"], titles: [] }).map((l) => l.href);
    expect(hrefs).toEqual(["https://my.jobstreet.com/jobs", "https://malaysia.indeed.com/jobs"]);
  });
  it("gives nothing when no country is chosen", () => {
    expect(jobBoardLinks({ countries: [], titles: ["x"] })).toEqual([]);
  });
});
