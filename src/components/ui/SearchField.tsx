import type { ComponentProps } from "react";
import { Icon } from "./Icon";
import { CLOSE, SEARCH } from "./icons";

/** An M3 search bar. */
export function SearchField({
  label,
  placeholder = label,
  value,
  onChange,
  isLarge,
  className = "",
  ...input
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** The main thing on its page. */
  isLarge?: boolean;
  className?: string;
} & Omit<ComponentProps<"input">, "value" | "onChange" | "className">) {
  return (
    <label
      className={`flex min-w-0 items-center rounded-full bg-surface-container-high text-on-surface-variant has-focus-visible:outline-3 has-focus-visible:outline-secondary ${
        isLarge
          ? "h-14 w-full max-w-180 flex-none gap-3 pr-2 pl-4"
          : "h-10 flex-[1_1_200px] gap-2.5 pr-1 pl-3.5"
      } ${className}`}
    >
      <Icon path={SEARCH} size={isLarge ? 24 : 20} />
      <input
        aria-label={label}
        {...input}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className={`h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-on-surface outline-none placeholder:text-on-surface-variant ${isLarge ? "text-body-large" : "text-body-medium"}`}
      />
      {value && (
        <button
          type="button"
          aria-label="Очистить поиск"
          onClick={() => onChange("")}
          className="grid size-8 flex-none cursor-pointer place-items-center rounded-full border-0 bg-transparent state-layer p-0 text-on-surface-variant"
        >
          <Icon path={CLOSE} size={20} />
        </button>
      )}
    </label>
  );
}
