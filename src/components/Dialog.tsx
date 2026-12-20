"use client";

import type { ReactNode } from "react";
import { useModalDialog } from "@/components/ui/use-modal-dialog";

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
  return (
    <dialog
      {...useModalDialog(onClose, keepOpen)}
      aria-label={title}
      className="m-auto max-h-[90dvh] w-[min(620px,calc(100vw-24px))] max-w-none overflow-auto overscroll-contain rounded-lg border-0 bg-surface-container-high p-0 text-on-surface shadow-level3 transition duration-300 ease-emphasized-decelerate outline-none backdrop:bg-scrim/50 starting:scale-95 starting:opacity-0"
    >
      {/* Fills the dialog, so that only a click beside it lands on the dialog itself. */}
      <div className="flex flex-col gap-4 p-5 medium:p-6">
        <h2 className="text-title-large">{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
