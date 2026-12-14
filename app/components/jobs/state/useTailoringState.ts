"use client";

import { useEffect, useRef, useState } from "react";
import { markJobApplied } from "@/lib/appliedJobs";
import { downloadCV as downloadCVAction, downloadCoverLetter as downloadCoverLetterAction, PopupBlockedError } from "@/lib/cvActions";
import { saveTailoredAnalysis } from "@/lib/jobs/analysisCache";
import { needsFreeDescription, needsLinkedInDescription } from "@/lib/jobs/descriptions";
import { FreeTailorState, JobsCache } from "@/lib/jobs/types";
import { LINKEDIN_JOBS_CACHE_KEY, loadJSON, saveJSON } from "@/lib/persist";
import { Analysis, BatchItem, Job, Profile } from "@/lib/types";

// Tailoring a CV for one job (paid and free routes), the Apply and free-tailor modals, downloads.
export function useTailoringState({ profile, patchItem, setSelectedId, setActionError }: {
  profile: Profile;
  patchItem: (jobId: string, patch: Partial<BatchItem>) => void;
  setSelectedId: (id: string | null) => void;
  setActionError: (message: string | null) => void;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null); // e.g. "letter:<jobId>" | "tailor:<jobId>"

  const [applyItem, setApplyItem] = useState<BatchItem | null>(null);
  const [freeTailor, setFreeTailor] = useState<FreeTailorState | null>(null);

  const tailoringBusy = busy?.startsWith("tailor:") === true;

  // "Copied" flashes use short timers. They are tracked so a second click
  // restarts the flash, and so none can fire after the page is gone.
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const freeCopiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      if (freeCopiedTimer.current) clearTimeout(freeCopiedTimer.current);
    },
    [],
  );

  async function ensureLinkedInDescription(job: Job, signal?: AbortSignal): Promise<Job> {
    if (needsFreeDescription(job)) {
      const response = await fetch(`/api/jobs/description?id=${encodeURIComponent(job.id)}`, {
        signal,
      });
      const data = (await response.json().catch(() => null)) as
        | { description?: string; error?: string }
        | null;
      if (!response.ok || !data?.description) {
        throw new Error(
          data?.error || "The job description could not be loaded. Please try again shortly."
        );
      }
      const hydratedJob = { ...job, description: data.description };
      patchItem(job.id, { job: hydratedJob });
      return hydratedJob;
    }
    if (!needsLinkedInDescription(job)) return job;
    const jobId = job.id.replace(/^linkedin-/, "");
    const params = new URLSearchParams({ source: "linkedin", jobId });
    const response = await fetch(`/api/jobs?${params.toString()}`, { signal });
    const data = (await response.json().catch(() => null)) as
      | { description?: string; error?: string }
      | null;
    if (!response.ok || !data?.description) {
      throw new Error(
        data?.error || "The LinkedIn job description could not be loaded. Please try again shortly."
      );
    }

    const hydratedJob = { ...job, description: data.description };
    patchItem(job.id, { job: hydratedJob });

    const cache = loadJSON<JobsCache | null>(LINKEDIN_JOBS_CACHE_KEY, null);
    if (cache?.jobs?.length) {
      saveJSON(LINKEDIN_JOBS_CACHE_KEY, {
        ...cache,
        jobs: cache.jobs.map((cachedJob) =>
          cachedJob.id === job.id ? hydratedJob : cachedJob
        ),
      });
    }
    return hydratedJob;
  }

  // Runs the real, paid Claude call for exactly one job — only fired when
  // the user explicitly asks to tailor that specific vacancy, not for every
  // result in the list.
  async function tailorJob(item: BatchItem, rewriteExisting = false) {
    if (item.analysis && !rewriteExisting) {
      setSelectedId(item.job.id);
      setActionError(null);
      return;
    }

    const key = `tailor:${item.job.id}`;
    setBusy(key);
    setActionError(null);
    // fetch() has no built-in timeout — if the serverless function hangs or
    // is killed past its own maxDuration without a clean response, the
    // request would otherwise sit as pending forever and the button would
    // stay stuck on "Tailoring with Claude…" indefinitely.
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 70_000);
    try {
      const hydratedJob = await ensureLinkedInDescription(item.job, controller.signal);
      const workingItem = hydratedJob === item.job ? item : { ...item, job: hydratedJob };
      // The photo can be a large base64 JPEG and is not used by Claude.
      // Preserve the Profile shape while keeping it out of the request body.
      const analysisProfile = { ...profile, photo: "" };
      const analysisJob = {
        id: hydratedJob.id,
        title: hydratedJob.title,
        company: hydratedJob.company,
        location: hydratedJob.location,
        description: hydratedJob.description,
      };
      const r = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ job: analysisJob, profile: analysisProfile }),
        signal: controller.signal,
      });
      const payload = await r.json().catch(() => null);
      if (!r.ok) {
        throw new Error(payload?.error || "Tailoring failed — try again.");
      }
      const analysis = payload as Analysis;
      if (!analysis || analysis.demo) {
        throw new Error(
          analysis?.demoNote ||
            "Live tailoring was unavailable. Your existing preview was left unchanged."
        );
      }

      const tailoredAt = Date.now();
      const completedItem: BatchItem = {
        ...workingItem,
        analysis,
        tailoredAt,
        status: "done",
      };
      patchItem(item.job.id, { job: hydratedJob, analysis, tailoredAt, status: "done" });
      saveTailoredAnalysis(hydratedJob, profile, analysis, tailoredAt);
      setApplyItem(completedItem);
    } catch (e: any) {
      const message = e?.name === "AbortError" ? "Tailoring timed out — try again." : e?.message;
      setActionError(message || "Tailoring failed — try again.");
    } finally {
      clearTimeout(timeout);
      setBusy((b) => (b === key ? null : b));
    }
  }

  function patchFreeTailor(patch: Partial<FreeTailorState>) {
    setFreeTailor((prev) => (prev ? { ...prev, ...patch } : prev));
  }

  // Opens the free-tailoring modal and immediately fetches the prompt (a
  // parsing/formatting step only — /api/analyze/prompt never calls Claude,
  // so this is free and can't fail for cost/quota reasons).
  async function openFreeTailorModal(item: BatchItem) {
    if (item.analysis) {
      setSelectedId(item.job.id);
      return;
    }
    setFreeTailor({
      item,
      promptLoading: true,
      prompt: "",
      promptError: null,
      clipboardError: null,
      pasteText: "",
      pasteResetToken: 0,
      importing: false,
      importError: null,
      copied: false,
      hasCorrection: false,
    });
    try {
      const hydratedJob = await ensureLinkedInDescription(item.job);
      const hydratedItem = hydratedJob === item.job ? item : { ...item, job: hydratedJob };
      patchFreeTailor({ item: hydratedItem });
      const analysisProfile = { ...profile, photo: "" };
      const analysisJob = {
        id: hydratedJob.id,
        title: hydratedJob.title,
        company: hydratedJob.company,
        location: hydratedJob.location,
        description: hydratedJob.description,
      };
      const r = await fetch("/api/analyze/prompt", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ job: analysisJob, profile: analysisProfile }),
      });
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(data?.error || "Could not build the prompt.");
      patchFreeTailor({ promptLoading: false, prompt: data.prompt });
    } catch (e: any) {
      patchFreeTailor({
        promptLoading: false,
        promptError: e?.message || "Could not build the prompt — check your connection and try again.",
      });
    }
  }

  function closeFreeTailorModal() {
    setFreeTailor(null);
  }

  async function retryFreeTailorPrompt() {
    if (freeTailor) await openFreeTailorModal(freeTailor.item);
  }

  async function copyFreeTailorPrompt() {
    if (!freeTailor?.prompt) return;
    try {
      await navigator.clipboard.writeText(freeTailor.prompt);
      patchFreeTailor({ copied: true, clipboardError: null });
      if (freeCopiedTimer.current) clearTimeout(freeCopiedTimer.current);
      freeCopiedTimer.current = setTimeout(() => patchFreeTailor({ copied: false }), 2000);
    } catch {
      patchFreeTailor({
        clipboardError: "Couldn't copy automatically — select the prompt above and copy it manually.",
      });
    }
  }

  function openClaudeDesktop() {
    const prompt = freeTailor?.prompt;
    if (!prompt) return;

    // Official Claude Desktop deep link. It opens a new chat with the prompt
    // filled in for the user to review and send; it does not auto-submit.
    window.location.href = `claude://claude.ai/new?q=${encodeURIComponent(prompt)}`;
  }

  async function pasteFreeTailorReplyFromClipboard() {
    if (!freeTailor || freeTailor.importing) return;
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        throw new Error("empty");
      }
      patchFreeTailor({
        pasteText: text,
        importError: null,
        pasteResetToken: freeTailor.pasteResetToken + 1,
      });
    } catch {
      patchFreeTailor({
        importError: "Couldn't read the clipboard — paste Claude's full reply manually.",
      });
    }
  }

  // Parses whatever the user pasted back and, on success, feeds it into the
  // exact same downstream path as a real API tailoring result (same cache,
  // same Apply modal, same CV template) — the free flow is indistinguishable
  // from the paid one from this point on.
  async function submitFreeTailorPaste(pasteText: string) {
    if (!freeTailor || !pasteText.trim() || freeTailor.importing) return;
    const { item } = freeTailor;
    patchFreeTailor({ importing: true, importError: null });
    try {
      const analysisProfile = { ...profile, photo: "" };
      const analysisJob = {
        id: item.job.id,
        title: item.job.title,
        company: item.job.company,
        location: item.job.location,
        description: item.job.description,
      };
      const r = await fetch("/api/analyze/import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: pasteText, profile: analysisProfile, job: analysisJob }),
      });
      const data = await r.json().catch(() => null);
      if (!r.ok) {
        const correctionPrompt =
          typeof data?.correctionPrompt === "string" ? data.correctionPrompt : "";
        patchFreeTailor({
          importing: false,
          importError: correctionPrompt
            ? data?.error || "That response needs one fix."
            : data?.error || "Could not import that response.",
          ...(correctionPrompt
            ? {
                prompt: correctionPrompt,
                promptError: null,
                pasteText: "",
                pasteResetToken: freeTailor.pasteResetToken + 1,
                copied: false,
                hasCorrection: true,
              }
            : { hasCorrection: false }),
        });
        return;
      }
      const analysis = data as Analysis;
      const tailoredAt = Date.now();
      const completedItem: BatchItem = { ...item, analysis, tailoredAt, status: "done" };
      patchItem(item.job.id, { analysis, tailoredAt, status: "done" });
      saveTailoredAnalysis(item.job, profile, analysis, tailoredAt);
      setApplyItem(completedItem);
      setFreeTailor(null);
    } catch (e: any) {
      patchFreeTailor({
        importing: false,
        importError:
          e?.message || "Could not import that response — check you pasted the full reply and try again.",
      });
    }
  }

  function copy(text: string, label: string) {
    navigator.clipboard?.writeText(text);
    setCopied(label);
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(null), 1500);
  }

  // Respects the user's preferred download format and template (Profile →
  // CV Format / CV Template). Used by the apply modal's standalone "Resume"
  // button; actual generation logic lives in lib/cvActions.tsx so the
  // Applied Jobs page can re-download with the exact same code.
  async function downloadCV(item: BatchItem) {
    if (!item.analysis) return;
    const key = `resume:${item.job.id}`;
    setBusy(key);
    try {
      await downloadCVAction(profile, item);
    } catch (error) {
      console.error("Resume generation failed", error);
      setActionError(
        error instanceof PopupBlockedError ? error.message : "Could not generate the resume. Refresh the page and try again."
      );
    } finally {
      setBusy((b) => (b === key ? null : b));
    }
  }

  async function downloadCoverLetter(item: BatchItem) {
    if (!item.analysis) return;
    const key = `letter:${item.job.id}`;
    setBusy(key);
    try {
      await downloadCoverLetterAction(profile, item);
    } catch (error) {
      console.error("Cover-letter generation failed", error);
      setActionError(
        error instanceof PopupBlockedError ? error.message : "Could not generate the cover letter. Refresh the page and try again."
      );
    } finally {
      setBusy((b) => (b === key ? null : b));
    }
  }

  // "Apply with this CV" opens a modal with three independent actions —
  // download the resume, download the cover letter, and open the posting —
  // so the user can pick whichever they need instead of a forced sequence.
  function openApplyModal(item: BatchItem) {
    setApplyItem(item);
  }

  function closeApplyModal() {
    setApplyItem(null);
  }

  // Clicking through to the real posting is what counts as "applying" — no
  // separate manual step, so this also records it in the Applied Jobs list.
  function goToPosting() {
    if (!applyItem?.job.applyLink) return;
    window.open(applyItem.job.applyLink, "_blank", "noopener,noreferrer");
    markJobApplied(applyItem);
  }

  const formatLabel =
    profile.cvFormat === "pdf" ? "PDF" : profile.cvFormat === "docx" ? "DOCX" : "PDF + DOCX";

  return { applyItem, busy, closeApplyModal, closeFreeTailorModal, copied, copy, copyFreeTailorPrompt, downloadCV, downloadCoverLetter, formatLabel, freeTailor, goToPosting, openApplyModal, openClaudeDesktop, openFreeTailorModal, pasteFreeTailorReplyFromClipboard, retryFreeTailorPrompt, submitFreeTailorPaste, tailorJob, tailoringBusy };
}
