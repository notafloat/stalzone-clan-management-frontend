import type { ReactNode } from "react";
import { isNumeric } from "@/lib/is-numeric";

export function StatCard({
  label,
  value,
  hint,
  valueClassName = "",
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  valueClassName?: string;
}) {
  return (
    <div className="flex min-w-0 flex-[1_1_160px] flex-col gap-1 rounded-md bg-surface-container-low px-4 py-3 max-medium:px-3">
      <div className="text-body-small text-on-surface-variant">{label}</div>
      <div
        className={`text-title-large wrap-anywhere ${isNumeric(value) ? "font-mono" : ""} ${valueClassName}`}
      >
        {value}
      </div>
      <div className="min-h-4 text-body-small text-on-surface-variant">
        {hint}
      </div>
    </div>
  );
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-2">{children}</div>;
}
