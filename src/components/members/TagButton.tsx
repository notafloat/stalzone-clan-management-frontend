import { Icon } from "@/components/ui/Icon";
import { LABEL } from "@/components/ui/icons";
import { ICON_BUTTON } from "@/components/ui/styles";

/**
 * Opens a player's tags from a list. In a table it takes no room, and shows up when the mouse is on
 * the row, which needs `group`.
 */
export function TagButton({
  name,
  isInTable = false,
  onClick,
}: {
  name: string;
  isInTable?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title="Пометки"
      aria-label={`Пометки: ${name}`}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={`${ICON_BUTTON} size-6 ${
        isInTable
          ? "-mr-6 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
          : ""
      }`}
    >
      <Icon path={LABEL} size={16} />
    </button>
  );
}
