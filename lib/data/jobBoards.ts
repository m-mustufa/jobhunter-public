import { COUNTRY_SOURCES } from "./countries";

export type JobBoardLink = { label: string; href: string };

const slug = (text: string) =>
  text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/**
 * Links to job boards we cannot crawl (JobStreet blocks automated access), so
 * the user can open the same search there by hand. One link per chosen country
 * that has a site, using the first title. These are plain links the user
 * clicks; nothing is fetched.
 */
export function jobBoardLinks(rules: { countries: string[]; titles: string[] }): JobBoardLink[] {
  const title = slug(rules.titles[0] ?? "");
  const links: JobBoardLink[] = [];
  for (const country of rules.countries) {
    const host = COUNTRY_SOURCES[country]?.jobstreet;
    if (!host) continue;
    links.push({
      label: `JobStreet ${country}`,
      href: `https://${host}/${title ? `${title}-jobs` : "jobs"}`,
    });
  }
  return links;
}
