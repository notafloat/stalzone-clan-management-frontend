// Shared with client components: must not import server-only modules (lib/auth, lib/env, lib/stalzone/client, roster).
import { DAY_FORMS, pluralRu } from "@/lib/plural";
import type { AbsenceRules } from "@/lib/settings/settings";
import type { ClanRank } from "@/lib/stalzone/types";

const MS_PER_HOUR = 60 * 60 * 1000;

export interface MemberData {
  name: string;
  rank: ClanRank;
  joinTime: Date;
  /** null when the public profile was not found. */
  lastLogin: Date | null;
  daysInClan: number;
  daysSinceLastLogin: number | null;
  tags: string[];
  /** Only set for those with access to notes. */
  note?: string;
  noteUpdatedBy?: string;
}

type AbsenceFlag = "warn" | "crit";

/** Full class strings, so Tailwind can detect them. */
export const ABSENCE_STYLES: Record<
  AbsenceFlag,
  { label: string; className: string }
> = {
  warn: {
    label: "внимание",
    className: "bg-warning-container text-on-warning-container",
  },
  crit: {
    label: "неактивен",
    className: "bg-error-container text-on-error-container",
  },
};

/** An unknown last login also needs a look, but doesn't prove the player is inactive. */
export function absenceFlag(
  member: MemberData,
  rules: AbsenceRules,
): AbsenceFlag | null {
  if (rules.exclude.includes(member.rank)) return null;
  const days = member.daysSinceLastLogin;
  if (days === null) return "warn";
  if (days >= rules.crit) return "crit";
  return days >= rules.warn ? "warn" : null;
}

export function needsAttention(
  member: MemberData,
  rules: AbsenceRules,
): boolean {
  return absenceFlag(member, rules) !== null;
}

/** How long ago it was: to the hour on the first day, and then in days. */
export function formatLastLogin(
  { lastLogin, daysSinceLastLogin: days }: MemberData,
  now: number,
): string {
  if (!lastLogin || days === null) return "вход неизвестен";
  if (days > 0) return `${days} ${pluralRu(days, DAY_FORMS)} назад`;
  const hours = Math.floor((now - lastLogin.getTime()) / MS_PER_HOUR);
  return hours < 1 ? "меньше часа назад" : `${hours} ч назад`;
}

export const MAX_NOTE_LENGTH = 500;

/** The server of the only clan allowed on this site. */
export const REGION = "RU";

/** [MOZG] Zero Braincells. */
const ALLOWED_CLAN_ID = "2d959b5c-6954-4f61-9435-8447fe65f0b7";

export function isAllowedClan(clanId?: string): boolean {
  return clanId === ALLOWED_CLAN_ID;
}

const OFFICER_RANKS: ClanRank[] = ["OFFICER", "COLONEL", "LEADER"];

/** Only for how a rank looks. What a player may do is in `access.ts`. */
export function isOfficerRank(rank: ClanRank): boolean {
  return OFFICER_RANKS.includes(rank);
}

export const playerPath = (name: string) =>
  `/members/${encodeURIComponent(name)}`;

const ALLIANCE_LABELS = new Map([
  ["stalkers", "Сталкеры"],
  ["bandits", "Бандиты"],
  ["duty", "Долг"],
  ["freedom", "Свобода"],
  ["covenant", "Завет"],
  ["merc", "Наёмники"],
]);

export function allianceLabel(alliance?: string) {
  if (!alliance) return "—";
  return ALLIANCE_LABELS.get(alliance) ?? alliance;
}

type RankInfo = {
  id: ClanRank;
  label: string;
  color: string;
  /** Full class strings, so Tailwind can detect them. */
  badge: string;
};

/** Officers and above stand out; the others only have their sign in colour. */
export const PLAIN_BADGE = "bg-surface-container-highest text-on-surface";

/** In display order, highest rank first. */
export const CLAN_RANKS: RankInfo[] = [
  {
    id: "LEADER",
    label: "Лидер",
    color: "var(--md-sys-color-rank-leader)",
    badge: "bg-rank-leader-container text-on-rank-leader-container",
  },
  {
    id: "COLONEL",
    label: "Полковник",
    color: "var(--md-sys-color-rank-colonel)",
    badge: "bg-rank-colonel-container text-on-rank-colonel-container",
  },
  {
    id: "OFFICER",
    label: "Офицер",
    color: "var(--md-sys-color-rank-officer)",
    badge: "bg-rank-officer-container text-on-rank-officer-container",
  },
  {
    id: "SERGEANT",
    label: "Сержант",
    color: "var(--md-sys-color-rank-sergeant)",
    badge: PLAIN_BADGE,
  },
  {
    id: "SOLDIER",
    label: "Боец",
    color: "var(--md-sys-color-rank-soldier)",
    badge: PLAIN_BADGE,
  },
  {
    id: "COMMONER",
    label: "Рядовой",
    color: "var(--md-sys-color-on-surface-variant)",
    badge: PLAIN_BADGE,
  },
  {
    id: "RECRUIT",
    label: "Запасной",
    color: "var(--md-sys-color-outline)",
    badge: PLAIN_BADGE,
  },
];

export const RANK_BY_ID = Object.fromEntries(
  CLAN_RANKS.map((rank, order) => [rank.id, { ...rank, order }]),
) as Record<ClanRank, RankInfo & { order: number }>;
