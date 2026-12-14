// Shapes and limits shared by the jobs page, its hooks and its components.
import { Analysis, BatchItem, Job } from "@/lib/types";

export interface JobsCache {
  jobs: Job[];
  fetchedAt: number;
  keyword: string;
  sampleNote: string | null;
}

// State for the free Claude handoff: fetch the same prompt the paid path
// would send (no API call), open it prefilled in Claude Desktop, then import
// the reply. Building and importing remain independent so either step can be
// retried without losing the other's state.
export interface FreeTailorState {
  item: BatchItem;
  promptLoading: boolean;
  prompt: string;
  promptError: string | null;
  clipboardError: string | null;
  pasteText: string;
  // Bumped whenever `pasteText` is set from outside normal typing (clipboard
  // paste, a correction reset) — used as part of FreeTailorModal's `key` so
  // it remounts and re-seeds its local textarea state instead of the parent
  // needing to control every keystroke (see submitFreeTailorPaste).
  pasteResetToken: number;
  importing: boolean;
  importError: string | null;
  copied: boolean;
  // True right after a failed import replaces `prompt` with an
  // auto-generated corrected version — drives the modal auto-scrolling
  // back to step 1 and flagging it clearly, so the client can self-serve
  // the fix instead of having to ask what changed.
  hasCorrection: boolean;
}

export interface SavedTailoredAnalysis {
  jobSignature: string;
  analysis: Analysis;
  tailoredAt: number;
}

export interface TailoredAnalysisCache {
  version: number;
  profileSignature: string;
  entries: Record<string, SavedTailoredAnalysis>;
}

export const TAILORED_ANALYSIS_CACHE_VERSION = 2;

export const MAX_SAVED_ANALYSES = 30;

export type JobScore = { score: number; recommended: boolean };

export const PAGE_SIZE = 10;
