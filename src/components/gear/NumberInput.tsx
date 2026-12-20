"use client";

import { useState } from "react";
import { TEXT_FIELD } from "@/components/ui/styles";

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
      className={`${TEXT_FIELD} h-8 flex-none px-1.5 text-right font-mono ${className}`}
    />
  );
}
