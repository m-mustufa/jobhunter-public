"use client";

// First load: show the saved list at once, then reconcile with the server profile and jobs.
import { useEffect } from "react";
import { getProfileAnalysisSignature } from "@/lib/jobs/analysisCache";
import { JobsCache } from "@/lib/jobs/types";
import { DEFAULT_MASTER_CV } from "@/lib/masterCV";
import { JOBS_CACHE_KEY, JOB_LISTINGS_CLEARED_KEY, MASTER_CV_KEY, PROFILE_KEY, loadJSON } from "@/lib/persist";
import { DEFAULT_PROFILE, sanitizeProfile } from "@/lib/profile";
import { fetchStoredProfile } from "@/lib/profileStore";

type ProfileState = ReturnType<typeof import("./useProfileState").useProfileState>;
type JobListState = ReturnType<typeof import("./useJobListState").useJobListState>;

export function useBootstrap(profileState: ProfileState, list: JobListState) {
  const { setMasterCV, setProfile, setHydrated } = profileState;
  const { restoreCachedList, checkForNewJobs, runSearch, setSearched, setListingsCleared, setSampleNote } = list;
  // Hydrate persisted Master CV / Profile after mount (kept out of the
  // initial useState so server- and first-client-render markup match), then
  // either restore the last fetched job list from cache (instant, free) or
  // run a first search if nothing's cached yet.
  useEffect(() => {
    (async () => {
      const localMasterCV = loadJSON(MASTER_CV_KEY, DEFAULT_MASTER_CV);
      const localProfile = sanitizeProfile(loadJSON(PROFILE_KEY, DEFAULT_PROFILE));
      const cache = loadJSON<JobsCache | null>(JOBS_CACHE_KEY, null);
      const cachedList = cache && cache.jobs?.length ? cache : null;

      // With a saved list, show it at once using the profile saved in this
      // browser. Waiting for the server's copy of the profile (a storage read,
      // about a second) used to delay the first paint.
      if (cachedList) {
        setMasterCV(localMasterCV);
        setProfile(localProfile);
        setHydrated(true);
        restoreCachedList(cachedList, localProfile);
      }

      // Server (Vercel Blob) copy of the profile: the durable one that survives
      // incognito/other browsers/devices; local storage is only a fallback for
      // when the server copy is empty or unreachable.
      const remote = await fetchStoredProfile();
      const mCV = remote ? remote.masterCV : localMasterCV;
      const prof = remote ? sanitizeProfile(remote.profile) : localProfile;
      setMasterCV(mCV);
      setProfile(prof);
      setHydrated(true);

      if (cachedList) {
        // Only redo the list if the server's profile really differs.
        if (getProfileAnalysisSignature(prof) !== getProfileAnalysisSignature(localProfile)) {
          restoreCachedList(cachedList, prof);
        }
        void checkForNewJobs();
      } else if (loadJSON<number | null>(JOB_LISTINGS_CLEARED_KEY, null)) {
        setSearched(true);
        setListingsCleared(true);
        setSampleNote(
          "Saved listings are empty. Click Refresh listings to fetch fresh jobs."
        );
      } else {
        runSearch(prof, false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
