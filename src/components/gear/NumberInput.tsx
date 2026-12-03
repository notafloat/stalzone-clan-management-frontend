"use client";

import { useState } from "react";

/** "-23,82%" as a person types it. Null if it isn't a number from -max to max. */
function parseTyped(text: string, max: number): number | null {
  const match = text
    .replace(/\s/g, "")
    .replace("−", "-")
    .match(/^(-?\d{1,3})(?:[.,](\d{1,2}))?%?$/);
  if (!match) return null;
  const value = Number(`${match[1]}.${match[2] ?? 0}`);
  return Math.abs(value) <= max ? value : null;
}

/** For numbers with up to two decimals. Calls `onChange` with null while the text isn't one. */
export function NumberInput({
  label,
  text,
  max,
  disabled,
  onChange,
  className,
}: {
  label: string;
  /** The value as it's shown while nobody is typing. */
  text: string;
  max: number;
  disabled?: boolean;
  onChange: (value: number | null) => void;
  className: string;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const isWrong = Boolean(typed) && parseTyped(typed ?? "", max) === null;
  return (
    <input
      value={typed ?? text}
      disabled={disabled}
      aria-label={label}
      aria-invalid={isWrong}
      onChange={(event) => {
        setTyped(event.target.value);
        onChange(parseTyped(event.target.value, max));
      }}
      onBlur={() => setTyped(null)}
      className={`h-8 flex-none rounded-md border border-solid bg-surface px-1.5 text-right font-jetbrains-mono text-[13px] outline-none focus:border-ink disabled:opacity-50 ${isWrong ? "border-tone-amber-58" : "border-edge-217"} ${className}`}
    />
  );
}
