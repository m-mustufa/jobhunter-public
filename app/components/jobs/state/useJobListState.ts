"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { postedWithin } from "@/lib/data/datePosted";
import { getJobRecommendation } from "@/lib/jobRecommendation";
import { needsFreeDescription, needsLinkedInDescription } from "@/lib/jobs/descriptions";
import { rankBatchItems, sortItemsByPostedDate, toBatchItems } from "@/lib/jobs/ranking";
import { fetchRecommendations, hashString } from "@/lib/jobs/recommendations";
import { JobScore, JobsCache, PAGE_SIZE } from "@/lib/jobs/types";
import { JOBS_CACHE_KEY, JOB_LISTINGS_CLEARED_KEY, JOB_SCORES_CACHE_KEY, LINKEDIN_JOBS_CACHE_KEY, loadJSON, removeJSON, saveJSON } from "@/lib/persist";
import { DEFAULT_SEARCH_RULES, SearchRules, matchesTitle } from "@/lib/settings/searchRules";
import { BatchItem, Job, JobsResponse, Profile } from "@/lib/types";

// The job list: loading, saved copy, filters, scores, selection and paging.
export function useJobListState({ profile, onSearchStart }: { profile: Profile; onSearchStart: () => void }) {
  const [keyword, setKeyword] = useState("");
  const [items, setItems] = useState<BatchItem[]>([]);
  // The user's own search rules (Settings): they drive the headline and the filter lists.
  const [rules, setRules] = useState<SearchRules>(DEFAULT_SEARCH_RULES);
  const [rulesLoaded, setRulesLoaded] = useState(false);
  const setupNeeded = rulesLoaded && rules.countries.length === 0;
  const [searching, setSearching] = useState(false);
  const [sampleNote, setSampleNote] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const [listingsCleared, setListingsCleared] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<"cv" | "letter">("cv");

  const [titleFilter, setTitleFilter] = useState("all");
  const [fieldFilter, setFieldFilter] = useState("all");
  // "all" = everything inside the Settings window; a number narrows it (days).
  const [postedFilter, setPostedFilter] = useState<"all" | number>("all");
  const [recommendedOnly, setRecommendedOnly] = useState(false);
  const [linkedinOnly, setLinkedinOnly] = useState(false);
  const [keywordSearchOpen, setKeywordSearchOpen] = useState(false);
  const [page, setPage] = useState(1);

  const jobsRequestRef = useRef<AbortController | null>(null);
  const jobsRequestIdRef = useRef(0);
  // The job the code selected on its own (not one the user clicked), so it can
  // follow the list if the order changes before the user picks anything.
  const autoSelectedRef = useRef<string | null>(null);
  // What the background checks need to read without being re-created on every render.
  const liveRef = useRef({
    fetchedAt: null as number | null,
    keyword: "",
    linkedinOnly: false,
    searching: false,
    profileKey: "",
    pendingSyncedAt: null as number | null,
  });
  const lastNewJobsCheckRef = useRef(0);

  // What the page is loading while `searching` is true, for the lock overlay.
  const [loadingKind, setLoadingKind] = useState<"load" | "refresh" | "linkedin">("load");

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => data?.searchRules && setRules(data.searchRules))
      .catch(() => undefined)
      .finally(() => setRulesLoaded(true));
  }, []);

  // Puts the browser's saved list on screen, together with the scores that were
  // saved for this same profile, so it appears in its final order straight away.
  function restoreCachedList(cache: JobsCache, prof: Profile) {
    if (cache.keyword) setKeyword(cache.keyword);
    setSampleNote(cache.sampleNote);
    setFetchedAt(cache.fetchedAt);
    setSearched(true);
    const key = JSON.stringify({ ...prof, photo: "" });
    const savedScores = loadJSON<{
      profileHash: string;
      scores: Record<string, JobScore>;
    } | null>(JOB_SCORES_CACHE_KEY, null);
    if (savedScores?.profileHash === hashString(key)) setRecs({ key, map: savedScores.scores });
    const scored = toBatchItems(cache.jobs, prof);
    setItemsSynced(scored);
    autoSelect(scored[0]?.job.id ?? null);
  }

  useEffect(() => {
    return () => jobsRequestRef.current?.abort();
  }, []);

  const itemsRef = useRef<BatchItem[]>([]);

  function setItemsSynced(next: BatchItem[]) {
    itemsRef.current = next;
    setItems(next);
  }

  function autoSelect(id: string | null) {
    autoSelectedRef.current = id;
    setSelectedId(id);
  }

  function patchItem(jobId: string, patch: Partial<BatchItem>) {
    const next = itemsRef.current.map((it) => (it.job.id === jobId ? { ...it, ...patch } : it));
    setItemsSynced(next);
  }

  // Fetches jobs — every one starts unanalyzed; real, AI-tailored CVs/cover
  // letters and the saved analysis are generated per-job, on demand, only when
  // the user clicks "Tailor CV for this job" (see tailorJob below). Keeps
  // this to one fetch that both the initial load and "Refresh listings" call.
  async function runSearch(
    profileForCache = profile,
    linkedinMode = linkedinOnly,
    forceRefresh = false
  ) {
    // Clearing is an explicit empty state. Keyword searches and source
    // switches must not silently refill it; only the clearly labelled
    // Refresh listings action is allowed to fetch a fresh provider snapshot.
    if (
      !forceRefresh &&
      (listingsCleared || loadJSON<number | null>(JOB_LISTINGS_CLEARED_KEY, null))
    ) {
      setSearched(true);
      setSelectedId(null);
      setItemsSynced([]);
      setPage(1);
      setFetchedAt(null);
      setSampleNote(
        "Saved listings are empty. Click Refresh listings to fetch fresh jobs."
      );
      return;
    }

    jobsRequestRef.current?.abort();
    const controller = new AbortController();
    const requestId = ++jobsRequestIdRef.current;
    jobsRequestRef.current = controller;
    // The page is locked while this runs, so it must always end.
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 120_000);

    setLoadingKind(linkedinMode ? "linkedin" : forceRefresh ? "refresh" : "load");
    setSearching(true);
    setPendingList(null);
    setSearched(true);
    setSelectedId(null);
    setItemsSynced([]);
    setFetchedAt(null);
    onSearchStart();
    setTitleFilter("all");
    setFieldFilter("all");
    setPostedFilter("all");
    setPage(1);

    let jobs: Job[] = [];
    let note: string | null = null;
    let providerSyncedAt: number | null = null;
    try {
      const params = new URLSearchParams();
      if (keyword) params.set("keyword", keyword);
      if (linkedinMode) params.set("source", "linkedin");
      if (forceRefresh) params.set("refresh", "1");
      const query = params.toString();
      const r = await fetch(`/api/jobs${query ? `?${query}` : ""}`, {
        signal: controller.signal,
      });
      const data = (await r.json().catch(() => null)) as JobsResponse | null;
      if (!data) throw new Error("The jobs service returned an invalid response.");
      if (!r.ok) {
        throw new Error(data.error || data.note || "Could not load jobs.");
      }
      jobs = data.jobs || [];
      providerSyncedAt =
        typeof data.providerSyncedAt === "number" &&
        Number.isFinite(data.providerSyncedAt)
          ? data.providerSyncedAt
          : null;
      if (linkedinMode && jobs.length > 0) {
        // A refreshed LinkedIn search intentionally contains lightweight
        // cards. Preserve descriptions that were already fetched on demand
        // so saved tailoring and the local cache remain useful.
        const previous = loadJSON<JobsCache | null>(LINKEDIN_JOBS_CACHE_KEY, null);
        const previousById = new Map(previous?.jobs?.map((job) => [job.id, job]) || []);
        jobs = jobs.map((job) => {
          const cachedJob = previousById.get(job.id);
          return needsLinkedInDescription(job) && cachedJob && !needsLinkedInDescription(cachedJob)
            ? { ...job, description: cachedJob.description }
            : job;
        });
      }
      note = data.note || (data.sample ? "Showing sample jobs." : null);
    } catch (error) {
      if (requestId !== jobsRequestIdRef.current || (controller.signal.aborted && !timedOut)) return;
      const cacheKey = linkedinMode ? LINKEDIN_JOBS_CACHE_KEY : JOBS_CACHE_KEY;
      const fallback = loadJSON<JobsCache | null>(cacheKey, null);
      if (fallback?.jobs?.length && fallback.keyword === keyword) {
        jobs = fallback.jobs;
        providerSyncedAt = fallback.fetchedAt;
        note = linkedinMode
          ? "LinkedIn could not be read — showing your last saved results."
          : "Could not refresh listings — showing your last saved results.";
      } else {
        note = timedOut
          ? "Loading took too long. Try Refresh again."
          : error instanceof Error
            ? error.message
            : "Could not reach the jobs service.";
      }
    } finally {
      clearTimeout(timeout);
      if (requestId === jobsRequestIdRef.current) {
        jobsRequestRef.current = null;
        setSearching(false);
      }
    }
    if (requestId !== jobsRequestIdRef.current) return;
    setSampleNote(note);

    setFetchedAt(providerSyncedAt);

    if (!jobs.length) return;

    removeJSON(JOB_LISTINGS_CLEARED_KEY);
    setListingsCleared(false);

    const scored = toBatchItems(jobs, profileForCache);
    setItemsSynced(scored);
    autoSelect(scored[0]?.job.id ?? null);

    const cacheTimestamp = providerSyncedAt || Date.now();
    setFetchedAt(cacheTimestamp);
    const cacheKey = linkedinMode ? LINKEDIN_JOBS_CACHE_KEY : JOBS_CACHE_KEY;
    const cached = saveJSON(cacheKey, {
      jobs,
      fetchedAt: cacheTimestamp,
      keyword,
      sampleNote: note,
    });
    // If the write failed (storage full), the previous copy would otherwise
    // survive and come back as a stale list on the next load. Drop it.
    if (!cached) removeJSON(cacheKey);
  }

  // The list on screen is the browser's saved copy, or the last one fetched. On
  // load, and when the tab is shown again, quietly ask the server whether it has
  // saved a newer list with jobs that are not on screen yet. If so the Refresh
  // button gets an "N new" badge. The list itself is never swapped under the user.
  async function checkForNewJobs() {
    const now = Date.now();
    if (now - lastNewJobsCheckRef.current < 30_000) return;
    lastNewJobsCheckRef.current = now;
    const live = liveRef.current;
    if (live.linkedinOnly || live.searching || itemsRef.current.length === 0) return;

    const startId = jobsRequestIdRef.current;
    try {
      const params = new URLSearchParams();
      if (live.keyword) params.set("keyword", live.keyword);
      const query = params.toString();
      const r = await fetch(`/api/jobs${query ? `?${query}` : ""}`);
      const data = (await r.json().catch(() => null)) as JobsResponse | null;
      if (!r.ok || !data?.jobs?.length || data.sample) return;
      if (jobsRequestIdRef.current !== startId) return;
      const serverAt =
        typeof data.providerSyncedAt === "number" && Number.isFinite(data.providerSyncedAt)
          ? data.providerSyncedAt
          : null;
      if (serverAt === null) return;
      if (live.fetchedAt !== null && serverAt <= live.fetchedAt) return;
      if (live.pendingSyncedAt !== null && serverAt <= live.pendingSyncedAt) return;

      const shownIds = new Set(itemsRef.current.map((item) => item.job.id));
      const newCount = data.jobs.filter((job) => !shownIds.has(job.id)).length;
      if (!newCount) return;

      // Score the new list first, so showing it later does not reorder anything.
      const scores = await fetchRecommendations(live.profileKey);
      if (jobsRequestIdRef.current !== startId) return;
      if (scores) {
        setRecs({ key: live.profileKey, map: scores });
        saveJSON(JOB_SCORES_CACHE_KEY, { profileHash: hashString(live.profileKey), scores });
      }
      setPendingList({ jobs: data.jobs, syncedAt: serverAt, note: data.note || null, newCount });
    } catch {
      // Offline or the server is busy: keep showing what is on screen.
    }
  }

  // Pressing Refresh while it carries an "N new" badge shows the newer saved
  // list at once, with no sync to wait for. Pressing Refresh again then runs a
  // real sync of the career sites.
  function applyPendingList() {
    const pending = pendingList;
    if (!pending) return;
    const scores = recs.key === profileKey ? recs.map : {};
    const scored = toBatchItems(pending.jobs, profile);
    const ranked = rankBatchItems(
      scored,
      profile,
      new Map(
        scored.map(
          (item) =>
            [
              item.job.id,
              needsFreeDescription(item.job)
                ? (scores[item.job.id] ?? { score: 0, recommended: false })
                : getJobRecommendation(profile, item.job),
            ] as const
        )
      )
    );
    setItemsSynced(ranked);
    if (!(selectedId && ranked.some((item) => item.job.id === selectedId))) {
      autoSelect(ranked[0]?.job.id ?? null);
    }
    setPage(1);
    setFetchedAt(pending.syncedAt);
    setSampleNote(pending.note);
    const saved = saveJSON(JOBS_CACHE_KEY, {
      jobs: pending.jobs,
      fetchedAt: pending.syncedAt,
      keyword,
      sampleNote: pending.note,
    });
    if (!saved) removeJSON(JOBS_CACHE_KEY);
    setPendingList(null);
  }

  function toggleLinkedInJobs() {
    if (searching) return;
    const next = !linkedinOnly;
    setLinkedinOnly(next);
    // The LinkedIn list starts plain: the Recommended filter returns to off.
    setRecommendedOnly(false);
    void runSearch(profile, next);
  }

  function submitKeywordSearch() {
    if (searching) return;
    setKeywordSearchOpen(false);
    void runSearch(profile, linkedinOnly, false);
  }

  const selected = items.find((it) => it.job.id === selectedId) || null;

  // The filter lists are the user's own titles and fields from Settings.
  const titleOptions = rules.titles;
  const domainOptions = rules.fields;
  const titleMatches = useCallback(
    (job: { title: string }, option: string) =>
      matchesTitle(job.title, { ...rules, titles: [option], excludeWords: [] }),
    [rules],
  );
  const fieldMatches = useCallback(
    (job: { title: string; company: string }, option: string) =>
      matchesTitle(`${job.title} ${job.company}`, { ...rules, titles: [option], excludeWords: [] }),
    [rules],
  );

  // Listings come without descriptions, and the Recommended score reads them,
  // so for those jobs the server scores them (same function) and sends back
  // only the small result. A job whose text is already loaded is scored here.
  // `recs.key` is the profile the scores were worked out for; scores for another
  // profile are ignored. Until they are known the list shows loaders instead of
  // a provisional order, so nothing jumps when they arrive.
  const [recs, setRecs] = useState<{ key: string; map: Record<string, JobScore> }>({
    key: "",
    map: {},
  });
  const [recsSettled, setRecsSettled] = useState(false);
  const [pendingList, setPendingList] = useState<{
    jobs: Job[];
    syncedAt: number;
    note: string | null;
    newCount: number;
  } | null>(null);
  const listKey = useMemo(() => items.map((item) => item.job.id).join("|"), [items]);
  const hasLiteJobs = items.some((item) => needsFreeDescription(item.job));
  const profileKey = useMemo(() => JSON.stringify({ ...profile, photo: "" }), [profile]);
  const scoresCoverList = useMemo(
    () =>
      recs.key === profileKey &&
      items.every((item) => !needsFreeDescription(item.job) || recs.map[item.job.id] !== undefined),
    [items, recs, profileKey]
  );
  const scoringPending = hasLiteJobs && !scoresCoverList && !recsSettled;
  liveRef.current = {
    fetchedAt,
    keyword,
    linkedinOnly,
    searching,
    profileKey,
    pendingSyncedAt: pendingList ? pendingList.syncedAt : null,
  };

  useEffect(() => {
    if (!hasLiteJobs) return;
    if (scoresCoverList) {
      setRecsSettled(true);
      return;
    }
    setRecsSettled(false);
    let cancelled = false;
    const timer = setTimeout(async () => {
      const scores = await fetchRecommendations(profileKey);
      if (cancelled) return;
      if (scores) {
        setRecs({ key: profileKey, map: scores });
        saveJSON(JOB_SCORES_CACHE_KEY, { profileHash: hashString(profileKey), scores });
      }
      // Settle even if the request failed, so the list shows (unscored) instead
      // of loading forever.
      setRecsSettled(true);
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasLiteJobs, listKey, profileKey]);

  // Look for a newer list when the tab is shown again, and every 5 minutes
  // while the page stays open, so the "N new" badge shows up on its own after
  // the scheduled sync has saved new jobs.
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible") void checkForNewJobs();
    };
    document.addEventListener("visibilitychange", check);
    const timer = setInterval(check, 5 * 60_000);
    return () => {
      document.removeEventListener("visibilitychange", check);
      clearInterval(timer);
    };
  }, []);

  const recommendations = useMemo(() => {
    return new Map(
      items.map((item) => {
        if (needsFreeDescription(item.job)) {
          const known = recs.key === profileKey ? recs.map[item.job.id] : undefined;
          return [item.job.id, known ?? { score: 0, recommended: false }] as const;
        }
        return [item.job.id, getJobRecommendation(profile, item.job)] as const;
      })
    );
  }, [items, profile, recs, profileKey]);

  const filteredItems = useMemo(() => {
    const filtered = items.filter((item) => {
      const recommendation = recommendations.get(item.job.id);
      const titleOk = titleFilter === "all" || titleMatches(item.job, titleFilter);
      const fieldOk = fieldFilter === "all" || fieldMatches(item.job, fieldFilter);
      const recommendedOk = !recommendedOnly || recommendation?.recommended === true;
      const dateOk = postedFilter === "all" || postedWithin(item.job.postedAt, item.job.firstSeenAt, postedFilter);
      return titleOk && fieldOk && recommendedOk && dateOk;
    });
    // Always newest first, whatever the source; Recommended only narrows the list.
    return sortItemsByPostedDate(filtered);
  }, [items, titleFilter, fieldFilter, postedFilter, recommendedOnly, recommendations, titleMatches, fieldMatches]);

  // The first job is selected before the server's Recommended scores arrive,
  // so the list can reorder under it. If the user has not picked a job
  // themselves, follow the new top of the list.
  useEffect(() => {
    const top = filteredItems[0]?.job.id;
    if (top && selectedId && selectedId === autoSelectedRef.current && top !== selectedId) {
      autoSelectedRef.current = top;
      setSelectedId(top);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recs]);

  useEffect(() => {
    if (!recommendedOnly) return;
    if (selectedId && filteredItems.some((item) => item.job.id === selectedId)) return;
    setSelectedId(filteredItems[0]?.job.id || null);
    setTab("cv");
  }, [filteredItems, recommendedOnly, selectedId]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filteredItems.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  function updateTitleFilter(v: string) {
    setTitleFilter(v);
    setPage(1);
  }

  function updateFieldFilter(v: string) {
    setFieldFilter(v);
    setPage(1);
  }

  function toggleRecommendedOnly() {
    setRecommendedOnly((current) => !current);
    setPage(1);
  }

  return { applyPendingList, checkForNewJobs, currentPage, domainOptions, fetchedAt, fieldFilter, filteredItems, items, keyword, keywordSearchOpen, linkedinOnly, listingsCleared, loadingKind, page, pageItems, patchItem, pendingList, postedFilter, profileKey, recommendations, recommendedOnly, restoreCachedList, rules, runSearch, sampleNote, scoringPending, searched, searching, selected, selectedId, setKeyword, setKeywordSearchOpen, setListingsCleared, setPage, setPostedFilter, setSampleNote, setSearched, setSelectedId, setTab, setupNeeded, submitKeywordSearch, tab, titleFilter, titleOptions, toggleLinkedInJobs, toggleRecommendedOnly, totalPages, updateFieldFilter, updateTitleFilter };
}
