import type {
  OperationSession,
  OperationSessionParticipant,
} from "@/lib/stalzone/types";
import { MAX_GEAR_LEVEL } from "./gear";

export type NamePeriod = { name: string; from: Date | null; to: Date | null };

/**
 * Operations stay under the nickname the player had at the time, and somebody else may use a
 * nickname before or after, so each one only counts for the days it was this player's.
 * `renames` must be oldest first.
 */
export function namePeriods(
  currentName: string,
  renames: { from: string; at: Date }[],
): NamePeriod[] {
  const periods: NamePeriod[] = [];
  let from: Date | null = null;
  for (const rename of renames) {
    periods.push({ name: rename.from, from, to: rename.at });
    from = rename.at;
  }
  periods.push({ name: currentName, from, to: null });
  return periods;
}

/** The part of each period that is after `since`, leaving out those that ended before it. */
export const periodsSince = (periods: NamePeriod[], since: Date | null) =>
  periods
    .filter(({ to }) => !since || !to || to > since)
    .map((period) => ({
      ...period,
      from:
        since && (!period.from || period.from < since) ? since : period.from,
    }));

export type SeenItem = { itemId: string; level: number; seenAt: Date };

const equipment = (player: OperationSessionParticipant) => [
  { itemId: player.armorItemId, level: player.armorLevel },
  { itemId: player.primaryWeaponItemId, level: player.primaryWeaponLevel },
  { itemId: player.secondaryWeaponItemId, level: player.secondaryWeaponLevel },
];

const toLevel = (value: unknown) =>
  Number.isInteger(value)
    ? Math.min(MAX_GEAR_LEVEL, Math.max(0, value as number))
    : 0;

/** Each item the player took into these operations, with its highest level and when it was last there. */
export function itemsFromSessions(
  sessions: OperationSession[],
  name: string,
): SeenItem[] {
  const items = new Map<string, SeenItem>();
  for (const { endTime, participants } of sessions) {
    const player = participants.find(({ username }) => username === name);
    const seenAt = new Date(endTime);
    if (!player || Number.isNaN(seenAt.getTime())) continue;
    for (const { itemId, level } of equipment(player)) {
      if (typeof itemId !== "string" || !itemId) continue;
      const known = items.get(itemId);
      items.set(itemId, {
        itemId,
        level: Math.max(known?.level ?? 0, toLevel(level)),
        seenAt: known && known.seenAt > seenAt ? known.seenAt : seenAt,
      });
    }
  }
  return [...items.values()];
}
