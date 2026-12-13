// Per-country source config. Adding a country or a source later is one new row here, no code change.
// Only values that were confirmed are listed. A country with no row still works for career sites;
// the job boards (Indeed, JobStreet, LinkedIn) are added to it as their adapters are built.

export type CountrySources = {
  /** Extra place words that identify the country in a job's location text (cities, regions). */
  places: string[];
  /** Indeed's country site, e.g. "malaysia.indeed.com". */
  indeed?: string;
  /** JobStreet's country site, e.g. "my.jobstreet.com". */
  jobstreet?: string;
  /** LinkedIn's numeric place id. Without one, the country name is used as free text. */
  linkedinGeoId?: string;
};

export const COUNTRY_SOURCES: Record<string, CountrySources> = {
  Malaysia: {
    places: ["Kuala Lumpur", "Selangor", "Petaling Jaya", "Penang", "George Town", "Johor Bahru", "Johor", "Cyberjaya", "Shah Alam", "Putrajaya", "Kuching", "Kota Kinabalu"],
    indeed: "malaysia.indeed.com",
    jobstreet: "my.jobstreet.com",
    linkedinGeoId: "106808692",
  },
  Thailand: {
    places: ["Bangkok", "Chiang Mai", "Phuket", "Pattaya", "Nonthaburi", "Samut Prakan", "Chonburi", "Khon Kaen"],
    indeed: "th.indeed.com",
    linkedinGeoId: "105146118",
  },
  Singapore: {
    places: [],
    indeed: "sg.indeed.com",
    linkedinGeoId: "102454443",
  },
};

/** Words that identify one selected country inside a job's location text: its name plus its known places. */
export function countryTerms(country: string): string[] {
  return [country, ...(COUNTRY_SOURCES[country]?.places ?? [])];
}

/** LinkedIn's id for "Worldwide". */
export const LINKEDIN_WORLDWIDE_GEO_ID = "92000000";
