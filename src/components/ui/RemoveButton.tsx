import type { MouseEventHandler } from "react";
import { Icon } from "./Icon";
import { CLOSE } from "./icons";
import { ICON_BUTTON } from "./styles";

/** The cross beside something that can be taken out of a list. */
export function RemoveButton({
  label,
  disabled,
  onClick,
}: {
  /** What it does, with the name of the thing. */
  label: string;
  disabled?: boolean;
  onClick: MouseEventHandler<HTMLButtonElement>;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`${ICON_BUTTON} size-8`}
    >
      <Icon path={CLOSE} size={18} />
    </button>
  );
}
