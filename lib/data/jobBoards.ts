import { COUNTRY_SOURCES } from "./countries";

export type JobBoardLink = { label: string; href: string };

const slug = (text: string) =>
  text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/**
 * Links to job boards we cannot crawl (JobStreet and Indeed block automated access), so
 * the user can open the same search there by hand. One link per chosen country
 * that has a site, using the first title. These are plain links the user
 * clicks; nothing is fetched.
 */
export function jobBoardLinks(rules: { countries: string[]; titles: string[] }): JobBoardLink[] {
  const query = (rules.titles[0] ?? "").trim();
  const title = slug(query);
  const links: JobBoardLink[] = [];
  for (const country of rules.countries) {
    const sources = COUNTRY_SOURCES[country];
    if (sources?.jobstreet) {
      links.push({
        label: `JobStreet ${country}`,
        href: `https://${sources.jobstreet}/${title ? `${title}-jobs` : "jobs"}`,
      });
    }
    if (sources?.indeed) {
      links.push({
        label: `Indeed ${country}`,
        href: `https://${sources.indeed}/jobs${query ? `?q=${encodeURIComponent(query)}` : ""}`,
      });
    }
  }
  return links;
}
