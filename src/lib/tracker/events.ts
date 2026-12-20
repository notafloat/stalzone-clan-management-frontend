import type { EventType } from "@/lib/db/schema";
import { RANK_BY_ID } from "@/lib/members/members";
import type { ClanRank } from "@/lib/stalzone/types";

export const EVENT_STYLES: Record<EventType, { label: string; color: string }> =
  {
    joined: { label: "Вступил", color: "var(--md-sys-color-success)" },
    left: { label: "Покинул", color: "var(--md-sys-color-error)" },
    promoted: { label: "Повышен", color: "var(--md-sys-color-tertiary)" },
    demoted: { label: "Понижен", color: "var(--md-sys-color-warning)" },
    renamed: {
      label: "Переименован",
      color: "var(--md-sys-color-on-surface-variant)",
    },
  };

const EMPTY_VALUE_COLOR = "var(--md-sys-color-outline)";

/** A rank, except for renames, where the value is a name. */
export function displayValue(type: EventType, value: string | null) {
  if (!value) return { text: "—", color: EMPTY_VALUE_COLOR };
  const rank = type === "renamed" ? undefined : RANK_BY_ID[value as ClanRank];
  return { text: rank?.label ?? value, color: rank?.color };
}
