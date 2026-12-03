"use client";

import { useEffect, type ReactNode } from "react";

/**
 * A box in the middle of the screen. Clicking beside it or pressing Escape closes it, unless
 * `keepOpen` says there is something to lose.
 */
export function Dialog({
  title,
  keepOpen,
  onClose,
  children,
}: {
  title: string;
  keepOpen: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (keepOpen) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [keepOpen, onClose]);

  return (
    <>
      <div
        onClick={keepOpen ? undefined : onClose}
        className="fixed inset-0 z-50 bg-[rgba(23,25,30,0.32)]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="fixed top-1/2 left-1/2 z-51 flex max-h-[90vh] w-[min(620px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-auto rounded-xl border border-solid border-line-227 bg-surface p-5 text-ink shadow-[0_10px_30px_rgba(23,25,30,0.25)]"
      >
        <div className="text-lg font-semibold">{title}</div>
        {children}
      </div>
    </>
  );
}

/** Full class strings for the buttons at the bottom of a dialog. */
export const DIALOG_BUTTON =
  "h-9 cursor-pointer rounded-md border border-solid border-edge-217 bg-surface px-3.5 text-[13.5px] hover:bg-hover disabled:cursor-default disabled:opacity-50";
export const DIALOG_MAIN_BUTTON =
  "h-9 cursor-pointer rounded-md border border-solid border-ink bg-ink px-3.5 text-[13.5px] font-semibold text-on-ink disabled:cursor-default disabled:opacity-50";
