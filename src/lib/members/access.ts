import type { ClanRank } from "@/lib/stalzone/types";

/** What the leader and colonels can open to a member. They have all of it themselves. */
export const PERMISSIONS = [
  {
    id: "squads",
    label: "Отряды",
    hint: "Собирать отряды и применять к сбору шаблоны",
  },
  {
    id: "kv",
    label: "КВ",
    hint: "Создавать и удалять КВ, отмечать явку, вносить статистику",
  },
  {
    id: "maps",
    label: "Карты",
    hint: "Загружать карты и рисовать на них планы",
  },
  {
    id: "tags",
    label: "Пометки",
    hint: "Менять пометки рядом с никами: их видит весь клан",
  },
  {
    id: "notes",
    label: "Заметки",
    hint: "Видеть и писать закрытые заметки об игроках и событиях клана",
  },
  {
    id: "gear",
    label: "Снаряжение",
    hint: "Менять снаряжение других игроков. Своё может менять каждый",
  },
  {
    id: "settings",
    label: "Настройки",
    hint: "Шаблоны отрядов, правила неактивности и дни КВ",
  },
] as const;

/** Whoever writes a note should know who will read it. */
export const NOTE_AUDIENCE = "видна только тем, кому открыты заметки";

export type Permission = (typeof PERMISSIONS)[number]["id"];

export const ALL_PERMISSIONS: readonly Permission[] = PERMISSIONS.map(
  ({ id }) => id,
);

const isPermission = (value: string): value is Permission =>
  PERMISSIONS.some(({ id }) => id === value);

const FULL_ACCESS_RANKS: ClanRank[] = ["LEADER", "COLONEL"];

/** They may do everything, and are the only ones who decide what the others may. */
export const hasFullAccess = (rank: ClanRank) =>
  FULL_ACCESS_RANKS.includes(rank);

/** By player: what to open (true) and to close (false). The rest stays as it is. */
export type AccessChanges = Record<
  string,
  Partial<Record<Permission, boolean>>
>;

/** Null if any of it isn't valid. */
export function parseAccessChanges(value: unknown): AccessChanges | null {
  if (typeof value !== "object" || value === null) return null;
  const players = Object.entries(value);
  const isValid = players.every(
    ([, changes]) =>
      typeof changes === "object" &&
      changes !== null &&
      Object.entries(changes).every(
        ([permission, isOpen]) =>
          isPermission(permission) && typeof isOpen === "boolean",
      ),
  );
  return isValid ? (value as AccessChanges) : null;
}

/** For changes that are waiting to be saved. The newer ones win. */
export function combineAccessChanges(
  older: AccessChanges,
  newer: AccessChanges,
): AccessChanges {
  const combined = { ...older };
  for (const [uuid, changes] of Object.entries(newer)) {
    combined[uuid] = { ...combined[uuid], ...changes };
  }
  return combined;
}

/** A member on the page where access is given. */
export type PlayerAccess = {
  uuid: string;
  name: string;
  rank: ClanRank;
  /** Oldest first. */
  grants: { permission: Permission; by: string; at: Date }[];
};
