"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useBootstrap } from "./state/useBootstrap";
import { useJobListState } from "./state/useJobListState";
import { useProfileState } from "./state/useProfileState";
import { useTailoringState } from "./state/useTailoringState";
import { useState } from "react";

type ProfileValue = ReturnType<typeof useProfileState>;
type JobListValue = ReturnType<typeof useJobListState>;
type TailoringValue = ReturnType<typeof useTailoringState> & {
  actionError: string | null;
  setActionError: (message: string | null) => void;
};

const ProfileContext = createContext<ProfileValue | null>(null);
const JobListContext = createContext<JobListValue | null>(null);
const TailoringContext = createContext<TailoringValue | null>(null);

function need<T>(value: T | null, hook: string): T {
  if (!value) throw new Error(`${hook} must be used inside <JobsProvider>`);
  return value;
}

export const useProfile = () => need(useContext(ProfileContext), "useProfile");
export const useJobList = () => need(useContext(JobListContext), "useJobList");
export const useTailoring = () => need(useContext(TailoringContext), "useTailoring");

// Owns the home page's state once and hands each part to the components that
// need it, so nothing is passed down through props.
export function JobsProvider({ children }: { children: ReactNode }) {
  const profile = useProfileState();
  const [actionError, setActionError] = useState<string | null>(null);
  const list = useJobListState({ profile: profile.profile, onSearchStart: () => setActionError(null) });
  const tailoring = useTailoringState({
    profile: profile.profile,
    patchItem: list.patchItem,
    setSelectedId: list.setSelectedId,
    setActionError,
  });
  useBootstrap(profile, list);

  return (
    <ProfileContext.Provider value={profile}>
      <JobListContext.Provider value={list}>
        <TailoringContext.Provider value={{ ...tailoring, actionError, setActionError }}>
          {children}
        </TailoringContext.Provider>
      </JobListContext.Provider>
    </ProfileContext.Provider>
  );
}
