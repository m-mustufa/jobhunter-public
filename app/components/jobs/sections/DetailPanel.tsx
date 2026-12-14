"use client";

import { AnalysisPanel } from "@/app/components/jobs/AnalysisPanel";
import { useJobList, useProfile, useTailoring } from "@/app/components/jobs/JobsContext";

export function DetailPanel() {
  const { profile } = useProfile();
  const { selected, setTab, tab } = useJobList();
  const { actionError, busy, copied, copy, downloadCoverLetter, formatLabel, openApplyModal, openFreeTailorModal, tailorJob } = useTailoring();
  return (
    <>
        <div className="lg:sticky lg:top-6 lg:self-start">
          <AnalysisPanel
            item={selected}
            profile={profile}
            formatLabel={formatLabel}
            tab={tab}
            setTab={setTab}
            copy={copy}
            copied={copied}
            busy={busy}
            actionError={actionError}
            onApply={openApplyModal}
            onTailor={tailorJob}
            onRewrite={(item) => tailorJob(item, true)}
            onFreeTailor={openFreeTailorModal}
            onDownloadLetter={downloadCoverLetter}
          />
        </div>
    </>
  );
}
