import type { FreeJobSource } from "./types";

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type DetectedSource = DistributiveOmit<FreeJobSource, "id" | "employer"> | null;

const LOCALE = /^[a-z]{2}(?:-[A-Za-z]{2})?$/;

/**
 * Works out which supported platform a career-site URL belongs to. It only parses the URL
 * (never fetches it), so a user-supplied address cannot make the server call anywhere.
 * Returns null for platforms we cannot read.
 */
export function detectSource(rawUrl: string): DetectedSource {
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split("/").filter(Boolean);

  if (/^jobs(?:\.eu)?\.lever\.co$/.test(host) && parts[0]) return { adapter: "lever", slug: parts[0] };
  if (/^(?:job-)?boards(?:\.eu)?\.greenhouse\.io$/.test(host) && parts[0]) return { adapter: "greenhouse", slug: parts[0] };
  if (/^(?:jobs|careers)\.smartrecruiters\.com$/.test(host) && parts[0]) return { adapter: "smartrecruiters", companyId: parts[0] };
  if (host === "apply.workable.com" && parts[0]) return { adapter: "workable", account: parts[0] };

  const workday = host.match(/^([a-z0-9-]+)\.wd\d+\.myworkdayjobs\.com$/);
  if (workday) {
    const site = parts.find((p) => !LOCALE.test(p));
    if (site) return { adapter: "workday", host, tenant: workday[1], site };
  }

  if (host.endsWith(".oraclecloud.com") || /\.oraclecloud\d*\.com$/.test(host)) {
    const i = parts.indexOf("sites");
    if (i >= 0 && parts[i + 1]) return { adapter: "oracle", host, site: parts[i + 1] };
  }
  return null;
}

/** Stable id for a user's source, safe for job ids. */
export function sourceId(employer: string): string {
  return employer.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "employer";
}
