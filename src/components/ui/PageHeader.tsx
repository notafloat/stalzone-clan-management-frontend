import type { ReactNode } from "react";

/** The top of a page: its title, a line of facts under it and its own controls beside it. */
export function PageHeader({
  title,
  supporting,
  children,
}: {
  title: ReactNode;
  supporting?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-headline-small text-balance medium:text-headline-medium">
          {title}
        </h1>
        {supporting && (
          <div className="mt-1 text-body-medium text-pretty text-on-surface-variant">
            {supporting}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}
