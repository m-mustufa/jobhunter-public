"use client";

import { useEffect, type RefObject } from "react";

// While a Claude call or a job load runs the page is modal: no scrolling, no
// pointer input and no keyboard focus reach it. Everything is put back when the
// lock ends or the page unmounts.
export function useUiLock(locked: boolean, rootRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!locked) return;

    const pageRoot = rootRef.current;
    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    pageRoot?.setAttribute("inert", "");
    pageRoot?.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    return () => {
      pageRoot?.removeAttribute("inert");
      pageRoot?.removeAttribute("aria-hidden");
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
    };
  }, [locked, rootRef]);
}
