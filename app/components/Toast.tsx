"use client";

import { useEffect } from "react";

export type ToastMessage = { ok: boolean; text: string };

/** A small floating message, top right. Disappears by itself (errors stay a little longer). */
export default function Toast({ message, onClose }: { message: ToastMessage | null; onClose: () => void }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onClose, message.ok ? 3500 : 7000);
    return () => clearTimeout(timer);
  }, [message, onClose]);

  if (!message) return null;
  const tone = message.ok
    ? "border-emerald-400/40 bg-emerald-950/90 text-emerald-100"
    : "border-red-400/40 bg-red-950/90 text-red-100";
  return (
    <div className="pointer-events-none fixed right-4 top-4 z-50 flex max-w-sm justify-end">
      <div
        role={message.ok ? "status" : "alert"}
        className={`pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-2xl shadow-black/40 backdrop-blur ${tone}`}
      >
        <span aria-hidden className="mt-0.5 text-base leading-none">{message.ok ? "✓" : "!"}</span>
        <span className="flex-1">{message.text}</span>
        <button type="button" onClick={onClose} aria-label="Dismiss" className="-mr-1 px-1 opacity-70 hover:opacity-100">×</button>
      </div>
    </div>
  );
}
