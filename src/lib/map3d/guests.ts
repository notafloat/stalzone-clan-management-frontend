/**
 * Lobbies of the 3D map: people without an account ask to come in by a link, and once they are let
 * in they are in a room of that lobby.
 */
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const GUEST_TERMS = [
  { id: "1h", label: "1 час", ms: HOUR },
  { id: "3h", label: "3 часа", ms: 3 * HOUR },
  { id: "1d", label: "Сутки", ms: DAY },
  { id: "7d", label: "Неделя", ms: 7 * DAY },
  { id: "30d", label: "30 дней", ms: 30 * DAY },
  { id: "forever", label: "Навсегда", ms: null },
] as const;
export type GuestTerm = (typeof GUEST_TERMS)[number]["id"];

/** What was decided last. */
export type GuestDecision = "waiting" | "admitted" | "refused" | "closed";

/** What it comes to now. */
export type GuestState = GuestDecision | "expired" | "link-closed";

export function guestStateOf(
  {
    decision,
    expiresAt,
    isLinkOpen,
  }: { decision: GuestDecision; expiresAt: Date | null; isLinkOpen: boolean },
  now: number,
): GuestState {
  if (!isLinkOpen) return "link-closed";
  const isOver = expiresAt !== null && expiresAt.getTime() <= now;
  return decision === "admitted" && isOver ? "expired" : decision;
}

export type GuestInfo = {
  id: string;
  name: string;
  state: GuestState;
  /** Null: for good, or nothing is decided. In ISO, as it comes from an endpoint too. */
  expiresAt: string | null;
  requestedAt: string;
  decidedBy: string | null;
};

export type GuestLink = {
  id: string;
  name: string;
  url: string;
  isOpen: boolean;
  createdBy: string;
  createdAt: string;
  guests: GuestInfo[];
};

/** How many wait in a lobby and how many were let in. */
export type LobbyCounts = { waiting: number; admitted: number };

/** For each member. The leader and colonels have no such limit. */
export const MAX_OWN_LINKS = 5;

export const MAX_LINK_NAME = 40;
export const MAX_GUEST_NAME = 24;

const tidy = (value: unknown) =>
  typeof value === "string"
    ? value.normalize().replace(/\s+/g, " ").trim()
    : "";

/** Null if it isn't valid. */
export function parseLinkName(value: unknown) {
  const name = tidy(value);
  return name && name.length <= MAX_LINK_NAME ? name : null;
}

/** Null if it isn't valid. Without brackets, as those mark a guest. */
export function parseGuestName(value: unknown) {
  const name = tidy(value);
  return name.length <= MAX_GUEST_NAME &&
    /^[\p{L}\p{N}][\p{L}\p{N} _.-]+$/u.test(name)
    ? name
    : null;
}

export const termOf = (value: unknown) =>
  GUEST_TERMS.find(({ id }) => id === value) ?? null;

/** On the map. A guest can't pass for a member of the clan who has the same name. */
export const guestLabel = (name: string) => `${name} (гость)`;
