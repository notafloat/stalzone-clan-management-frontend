import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { CHECK } from "./icons";
import { chip } from "./styles";

/** A check takes the place of the icon of a chosen filter, so that nothing moves. */
export function FilterChip({
  icon,
  count,
  isSelected,
  disabled,
  onClick,
  children,
}: {
  /** 18 px wide. */
  icon?: ReactNode;
  count?: number;
  isSelected: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={isSelected}
      disabled={disabled}
      onClick={onClick}
      className={`${chip(isSelected)} ${icon || isSelected ? "pl-2" : ""}`}
    >
      {isSelected ? <Icon path={CHECK} size={18} /> : icon}
      {children}
      {count !== undefined && (
        <span className="font-mono text-label-medium">{count}</span>
      )}
    </button>
  );
}
