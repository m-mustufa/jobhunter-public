// The browser keeps caches (profile, job lists, tailored CVs) in localStorage, which is shared by
// everyone who uses the same browser. To stop one account seeing another's cached data, the cache
// is stamped with the user it belongs to and wiped whenever a different user (or nobody, after
// sign-out) is looking at the page. The server is the source of truth, so a wipe only costs a refetch.

export const OWNER_KEY = "jobhunter:owner";
const PREFIX = "jobhunter:";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

/** Returns true if the cache was wiped. */
export function claimStorage(storage: StorageLike, userId: string | null): boolean {
  const owner = storage.getItem(OWNER_KEY);
  const mine = userId ?? "";
  if (owner === mine && owner !== null) return false;
  // Unknown or different owner: remove everything we ever stored, then (if signed in) take ownership.
  const stale: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key && key.startsWith(PREFIX)) stale.push(key);
  }
  for (const key of stale) storage.removeItem(key);
  if (userId) storage.setItem(OWNER_KEY, userId);
  return stale.some((key) => key !== OWNER_KEY);
}
