import { Profile } from "./types";

const VALID_CV_FORMATS: Profile["cvFormat"][] = ["pdf", "docx", "both"];
// Kept as a plain literal (not imported from lib/pdf/cvTemplates.ts) so this
// module doesn't pull React CV-template components into every place that
// imports sanitizeProfile — an unknown/stale value here just falls back to
// the default template at render time regardless.
export const DEFAULT_CV_TEMPLATE = "sidebar-v1";
// "sidebar-blue-v1" (Template 2) is temporarily hidden from selection — see
// lib/pdf/cvTemplates.ts. Left out here too so any profile that already has
// it saved self-heals back to the default on next load instead of silently
// rendering a template the UI no longer offers.
const VALID_CV_TEMPLATES = ["sidebar-v1"];

// Company names are kept exactly as the user wrote them; only stray whitespace
// is trimmed. (Kept as a function so callers that compare names stay unchanged.)
export function canonicalizeExperienceCompanyName(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

// Coerces an arbitrary value (an API response, or something read back from
// localStorage) into a fully-valid Profile — every array field guaranteed
// to be an array, every string field guaranteed to be a string. Needed
// because localStorage can hold data saved under an older, smaller Profile
// shape (e.g. from before Summary/Skills/Experience/Education existed);
// without this, missing fields come back `undefined` and crash anything
// that calls `.map()` on them.
export function sanitizeProfile(raw: any): Profile {
  return {
    name: typeof raw?.name === "string" ? raw.name : "",
    title: typeof raw?.title === "string" ? raw.title : "",
    location: typeof raw?.location === "string" ? raw.location : "",
    email: typeof raw?.email === "string" ? raw.email : "",
    phone: typeof raw?.phone === "string" ? raw.phone : "",
    links: Array.isArray(raw?.links) ? raw.links.map(String) : [],
    photo: typeof raw?.photo === "string" ? raw.photo : "",
    cvFormat: VALID_CV_FORMATS.includes(raw?.cvFormat) ? raw.cvFormat : "both",
    cvTemplate: VALID_CV_TEMPLATES.includes(raw?.cvTemplate) ? raw.cvTemplate : DEFAULT_CV_TEMPLATE,
    resumeFile:
      raw?.resumeFile &&
      typeof raw.resumeFile.name === "string" &&
      typeof raw.resumeFile.type === "string" &&
      typeof raw.resumeFile.dataUrl === "string"
        ? { name: raw.resumeFile.name, type: raw.resumeFile.type, dataUrl: raw.resumeFile.dataUrl }
        : null,
    summary: typeof raw?.summary === "string" ? raw.summary : "",
    skills: Array.isArray(raw?.skills) ? raw.skills.map(String) : [],
    experience: Array.isArray(raw?.experience)
      ? raw.experience.map((e: any) => ({
          company: canonicalizeExperienceCompanyName(e?.company),
          role: typeof e?.role === "string" ? e.role : "",
          dates: typeof e?.dates === "string" ? e.dates : "",
          bullets: Array.isArray(e?.bullets) ? e.bullets.map(String) : [],
        }))
      : [],
    education: Array.isArray(raw?.education) ? raw.education.map(String) : [],
    certifications: Array.isArray(raw?.certifications) ? raw.certifications.map(String) : [],
    languages: Array.isArray(raw?.languages) ? raw.languages.map(String) : [],
  };
}

// Placeholder profile that seeds the form on first run. Replace it with your
// own details in Settings; the Master CV is generated from it (lib/masterCV.ts).
export const DEFAULT_PROFILE: Profile = {
  name: "Jane Doe",
  title: "Your job title",
  location: "City, Country",
  email: "jane@example.com",
  phone: "+00 000 000 000",
  links: [],
  photo: "",
  cvFormat: "both",
  cvTemplate: DEFAULT_CV_TEMPLATE,
  resumeFile: null,
  summary: "A short summary of your experience. Replace this with your own.",
  skills: ["Skill one", "Skill two", "Skill three"],
  experience: [
    {
      company: "Example Company",
      role: "Your role",
      dates: "2020 - Present",
      bullets: ["Describe something you achieved here.", "Add more bullets for this role."],
    },
  ],
  education: ["Your degree, school"],
  certifications: [],
  languages: ["English"],
};
