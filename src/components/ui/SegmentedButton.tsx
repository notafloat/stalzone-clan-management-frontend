import Link from "next/link";
import type { ReactNode } from "react";

type Segment<T> = {
  value: T;
  label: ReactNode;
  /** Says more than the label, or says it in place of a picture. */
  title?: string;
  /** For a choice that has an address of its own. */
  href?: string;
};

/** An M3 segmented button: one of a few choices that are always in sight. */
export function SegmentedButton<T extends string | number | boolean>({
  label,
  options,
  value,
  disabled,
  onChange,
}: {
  /** What is being chosen. */
  label: string;
  options: readonly Segment<T>[];
  value: T;
  disabled?: boolean;
  /** Not needed for links. */
  onChange?: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex max-w-full scrollbar-none gap-0.5 self-start overflow-x-auto rounded-full border border-solid border-outline-variant p-0.75"
    >
      {options.map((option) => {
        const isSelected = option.value === value;
        const className = `flex h-8 flex-none cursor-pointer items-center justify-center rounded-full border-0 state-layer px-3.5 text-label-large whitespace-nowrap no-underline disabled:cursor-default disabled:opacity-38 ${
          isSelected
            ? "bg-secondary-container text-on-secondary-container"
            : "bg-transparent text-on-surface-variant"
        }`;
        return option.href ? (
          <Link
            key={String(option.value)}
            href={option.href}
            title={option.title}
            aria-current={isSelected ? "page" : undefined}
            className={className}
          >
            {option.label}
          </Link>
        ) : (
          <button
            key={String(option.value)}
            type="button"
            title={option.title}
            aria-label={
              typeof option.label === "string" ? undefined : option.title
            }
            aria-pressed={isSelected}
            disabled={disabled}
            onClick={() => onChange?.(option.value)}
            className={className}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
