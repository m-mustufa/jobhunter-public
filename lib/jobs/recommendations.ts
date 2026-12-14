import { JobScore } from "@/lib/jobs/types";

// A short, stable fingerprint of a string. Used to tell whether the scores kept
// in the browser were worked out for the profile that is loaded now.
export function hashString(value: string): string {
  let hash = 5381;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash * 33) ^ value.charCodeAt(index)) >>> 0;
  }
  return hash.toString(36);
}

// Asks the server to score every saved job against the profile (the Recommended
// marker needs each job's description, which the list does not carry).
// Deliberately not cancellable with an AbortController: a cancelled fetch
// rejects with an AbortError, which showed up as an "Unhandled Runtime Error"
// in development. A stale request just finishes and its result is ignored.
export async function fetchRecommendations(
  profileKey: string
): Promise<Record<string, JobScore> | null> {
  try {
    const response = await fetch("/api/jobs/recommendations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ profile: JSON.parse(profileKey) }),
    });
    const data = await response.json().catch(() => null);
    return response.ok && data?.recommendations ? data.recommendations : null;
  } catch {
    return null;
  }
}
