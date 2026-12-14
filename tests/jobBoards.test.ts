import { describe, expect, it } from "vitest";
import { jobBoardLinks } from "@/lib/data/jobBoards";

describe("jobBoardLinks", () => {
  it("links JobStreet only for chosen countries that have a site", () => {
    const links = jobBoardLinks({ countries: ["Malaysia", "Thailand"], titles: ["Frontend Developer", "QA"] });
    expect(links).toEqual([{ label: "JobStreet Malaysia", href: "https://my.jobstreet.com/frontend-developer-jobs" }]);
  });
  it("falls back to the general jobs page without a title", () => {
    expect(jobBoardLinks({ countries: ["Malaysia"], titles: [] })[0].href).toBe("https://my.jobstreet.com/jobs");
  });
  it("gives nothing when no country is chosen", () => {
    expect(jobBoardLinks({ countries: [], titles: ["x"] })).toEqual([]);
  });
});
