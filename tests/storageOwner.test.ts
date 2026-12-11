import { describe, expect, it } from "vitest";
import { claimStorage, OWNER_KEY } from "@/lib/storageOwner";

function fakeStorage(initial: Record<string, string> = {}) {
  const m = new Map(Object.entries(initial));
  return {
    m,
    get length() { return m.size; },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

describe("claimStorage", () => {
  it("keeps the cache for the same user", () => {
    const s = fakeStorage({ [OWNER_KEY]: "alice", "jobhunter:profile": "{}" });
    expect(claimStorage(s, "alice")).toBe(false);
    expect(s.m.has("jobhunter:profile")).toBe(true);
  });

  it("wipes another user's cache and takes ownership", () => {
    const s = fakeStorage({ [OWNER_KEY]: "alice", "jobhunter:profile": "{}", "jobhunter:masterCV": "x", other: "keep" });
    expect(claimStorage(s, "bob")).toBe(true);
    expect([...s.m.keys()].sort()).toEqual([OWNER_KEY, "other"].sort());
    expect(s.getItem(OWNER_KEY)).toBe("bob");
  });

  it("wipes an unstamped cache (from before accounts existed) for any user", () => {
    const s = fakeStorage({ "jobhunter:profile": "{}" });
    expect(claimStorage(s, "bob")).toBe(true);
    expect(s.m.has("jobhunter:profile")).toBe(false);
    expect(s.getItem(OWNER_KEY)).toBe("bob");
  });

  it("wipes everything when nobody is signed in", () => {
    const s = fakeStorage({ [OWNER_KEY]: "alice", "jobhunter:profile": "{}" });
    claimStorage(s, null);
    expect([...s.m.keys()]).toEqual([]);
  });

  it("is a no-op on an empty cache apart from the stamp", () => {
    const s = fakeStorage();
    expect(claimStorage(s, "bob")).toBe(false);
    expect(s.getItem(OWNER_KEY)).toBe("bob");
  });
});
