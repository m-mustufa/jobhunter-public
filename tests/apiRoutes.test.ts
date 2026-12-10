import { describe, expect, it } from "vitest";

import { GET as getEmployers } from "@/app/api/employers/route";
import { EMPLOYER_DIRECTORY } from "@/lib/employerDirectory";

// The static employer directory route. Profile, jobs, descriptions, recommendations and the
// scheduled sync have their own suites (tests/crawl/routes.test.ts).

describe("/api/employers", () => {
  it("lists every directory employer once, with a LinkedIn search link", async () => {
    const { employers, source } = await (await getEmployers()).json();
    const expected = EMPLOYER_DIRECTORY.reduce((sum, group) => sum + group.employers.length, 0);
    expect(source).toBe("reference");
    expect(employers).toHaveLength(expected);
    expect(new Set(employers.map((employer: any) => employer.id)).size).toBe(expected);
    for (const employer of employers) {
      expect(employer.name).toBeTruthy();
      expect(employer.industries).toHaveLength(1);
      expect(employer.jobsSearchUrl).toContain("linkedin.com");
    }
  });
});

