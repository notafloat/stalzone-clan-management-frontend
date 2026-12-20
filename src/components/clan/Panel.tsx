import type { ReactNode } from "react";
import { isNumeric } from "@/lib/is-numeric";

export function Panel({
  title,
  aside,
  className,
  children,
}: {
  title: string;
  aside?: ReactNode;
  className: string;
  children: ReactNode;
}) {
  return (
    <section
      className={`min-w-0 overflow-hidden rounded-md bg-surface-container-low ${className}`}
    >
      <div className="flex min-h-13 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-1.5">
        <h2 className="text-title-medium">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function PanelAsideText({ children }: { children: ReactNode }) {
  return (
    <span
      className={`text-body-small text-on-surface-variant ${isNumeric(children) ? "font-mono" : ""}`}
    >
      {children}
    </span>
  );
}
