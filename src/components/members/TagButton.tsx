/** Opens a player's tags from a list. In a table it shows up when the mouse is on the row, which needs `group`. */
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
      className={`size-5 flex-none cursor-pointer rounded-sm border border-dashed border-edge-213 bg-surface text-[13px] leading-none text-muted hover:border-ink hover:text-ink ${
        isInTable
          ? "opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
          : ""
      }`}
    >
      +
    </button>
  );
}
