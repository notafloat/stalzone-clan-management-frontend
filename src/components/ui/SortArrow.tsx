import { Icon } from "./Icon";
import { ARROW_DOWNWARD, ARROW_UPWARD } from "./icons";

/** Beside the title of the column that a table is sorted by. */
export const SortArrow = ({ isAscending }: { isAscending: boolean }) => (
  <Icon
    path={isAscending ? ARROW_UPWARD : ARROW_DOWNWARD}
    size={16}
    className="text-on-surface"
  />
);
