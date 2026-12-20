"use client";

import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { CLOSE } from "./icons";
import { ICON_BUTTON } from "./styles";
import { useModalDialog } from "./use-modal-dialog";

/** An M3 modal sheet: from the bottom of a compact window, and at the right side of a wider one. */
export function ModalSheet({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <dialog
      {...useModalDialog(onClose)}
      aria-label={label}
      className="mx-0 mt-auto mb-0 max-h-[88dvh] w-dvw max-w-none overflow-auto overscroll-contain rounded-t-lg border-0 bg-surface-container-low p-0 text-on-surface transition-transform duration-300 ease-emphasized-decelerate outline-none backdrop:bg-scrim/50 motion-reduce:transition-none medium:mr-0 medium:mb-0 medium:ml-auto medium:h-dvh medium:max-h-none medium:w-100 medium:rounded-l-lg medium:rounded-tr-none starting:translate-y-full medium:starting:translate-x-full medium:starting:translate-y-0"
    >
      <div className="pb-[env(safe-area-inset-bottom)]">{children}</div>
    </dialog>
  );
}

/** The title of a sheet or a panel beside the page, with the button that closes it. */
export function SheetHeader({
  onClose,
  actions,
  children,
}: {
  onClose: () => void;
  /** Buttons before the closing one. */
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-1 py-3 pr-2 pl-4">
      <div className="min-w-0 flex-1 pt-1.5">{children}</div>
      {actions}
      <button
        type="button"
        aria-label="Закрыть"
        onClick={onClose}
        className={`${ICON_BUTTON} size-10`}
      >
        <Icon path={CLOSE} />
      </button>
    </div>
  );
}
