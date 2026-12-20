import { dayKey } from "@/lib/dates";
import { shiftDay } from "./clan-stats";

/** What is known of a player on one day: a login, none, or why neither. */
export type DayStatus = "on" | "off" | "before" | "unknown";

/** `today` and the days before it, the oldest first. */
export const lastDays = (today: string, count: number) =>
  Array.from({ length: count }, (_, i) => shiftDay(today, i + 1 - count));

/** For each of the days. */
export function dayStatuses(
  days: string[],
  {
    activeDays,
    joinedAt,
    trackingStart,
  }: {
    activeDays: Set<string> | undefined;
    joinedAt: Date;
    /** Nothing was recorded before it. Null if nothing has been yet. */
    trackingStart: Date | null;
  },
): DayStatus[] {
  const joinDay = dayKey(joinedAt);
  const startDay = trackingStart && dayKey(trackingStart);
  return days.map((day) => {
    if (activeDays?.has(day)) return "on";
    if (day < joinDay) return "before";
    return startDay && day >= startDay ? "off" : "unknown";
  });
}

/** On how many days the player logged in, and of how many it is known. */
export function countActive(statuses: DayStatus[]) {
  const active = statuses.filter((status) => status === "on").length;
  const off = statuses.filter((status) => status === "off").length;
  return { active, known: active + off };
}
