"use client";

import { ApplyModal } from "@/app/components/jobs/ApplyModal";
import { FreeTailorModal } from "@/app/components/jobs/FreeTailorModal";
import { useTailoring } from "@/app/components/jobs/JobsContext";

export function ApplyFlow() {
  const { applyItem, busy, closeApplyModal, closeFreeTailorModal, copyFreeTailorPrompt, downloadCV, downloadCoverLetter, formatLabel, freeTailor, goToPosting, openClaudeDesktop, pasteFreeTailorReplyFromClipboard, retryFreeTailorPrompt, submitFreeTailorPaste } = useTailoring();
  return (
    <>
      {/* Apply flow: download resume, download cover letter, open posting —
          three independent actions instead of a forced sequence */}
      {applyItem && (
        <ApplyModal
          item={applyItem}
          busy={busy}
          onDownloadResume={downloadCV}
          onDownloadCoverLetter={downloadCoverLetter}
          onGoToPosting={goToPosting}
          onClose={closeApplyModal}
          formatLabel={formatLabel}
        />
      )}

      {/* Free tailoring flow: build the same prompt the paid call would send,
          hand it to Claude Desktop, then paste the reply back in to finish. */}
      {freeTailor && (
        <FreeTailorModal
          key={`${freeTailor.item.job.id}-${freeTailor.pasteResetToken}`}
          state={freeTailor}
          onCopyPrompt={copyFreeTailorPrompt}
          onOpenClaudeDesktop={openClaudeDesktop}
          onRetryPrompt={retryFreeTailorPrompt}
          onPasteFromClipboard={pasteFreeTailorReplyFromClipboard}
          onSubmitPaste={submitFreeTailorPaste}
          onClose={closeFreeTailorModal}
        />
      )}
    </>
  );
}
