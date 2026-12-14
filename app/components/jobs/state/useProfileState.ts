"use client";

import { useEffect, useState } from "react";
import { DEFAULT_MASTER_CV } from "@/lib/masterCV";
import { MASTER_CV_KEY, PROFILE_KEY, saveJSON } from "@/lib/persist";
import { DEFAULT_PROFILE } from "@/lib/profile";
import { Profile } from "@/lib/types";

// The candidate profile and master CV: kept in this browser and mirrored to the server.
export function useProfileState() {
  const [masterCV, setMasterCV] = useState(DEFAULT_MASTER_CV);
  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);

  const [hydrated, setHydrated] = useState(false);

  // Gated on `hydrated` so this can't fire with default values before the
  // load above has committed and clobber what's actually in storage.
  useEffect(() => {
    if (hydrated) saveJSON(MASTER_CV_KEY, masterCV);
  }, [masterCV, hydrated]);
  useEffect(() => {
    if (hydrated) saveJSON(PROFILE_KEY, profile);
  }, [profile, hydrated]);

  return { masterCV, profile, setHydrated, setMasterCV, setProfile };
}
