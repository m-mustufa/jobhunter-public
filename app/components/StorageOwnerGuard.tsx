"use client";

import { useState } from "react";
import { claimStorage } from "@/lib/storageOwner";

/**
 * Rendered before the page, so the cache of a previous user is gone before anything reads it.
 * `userId` comes from the server (the session), never from the browser.
 */
export default function StorageOwnerGuard({ userId }: { userId: string | null }) {
  useState(() => {
    if (typeof window !== "undefined") {
      try {
        claimStorage(window.localStorage, userId);
      } catch {
        // storage unavailable (private mode): nothing cached, nothing to leak
      }
    }
    return null;
  });
  return null;
}
