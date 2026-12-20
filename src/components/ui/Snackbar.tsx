import type { ReactNode } from "react";

/** A short message over the bottom of the page, beside the rail or above the navigation bar. */
export function Snackbar({
  isError,
  children,
}: {
  isError?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      role="status"
      className={`fixed bottom-[calc(96px+env(safe-area-inset-bottom))] left-1/2 z-70 flex min-h-12 w-max max-w-[min(560px,calc(100vw-24px))] -translate-x-1/2 items-center gap-3 rounded-sm px-4 py-2 text-body-medium shadow-level3 medium:bottom-6 medium:left-[calc(50%+40px)] ${
        isError
          ? "bg-error-container text-on-error-container"
          : "bg-inverse-surface text-inverse-on-surface"
      }`}
    >
      {children}
    </div>
  );
}
