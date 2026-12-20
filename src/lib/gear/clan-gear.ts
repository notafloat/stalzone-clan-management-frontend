// Shared with client components: must not import server-only modules.
import { foldText } from "@/lib/fold";
import type { ClanRank } from "@/lib/stalzone/types";
import { isConfirmed, type PlayerGear } from "./gear";

/** Gear changes over weeks, so after two months it's worth asking again. */
export const STALE_GEAR_DAYS = 60;

/** What a player has, and how long ago that was last confirmed. */
export type GearState = {
  /** Best first. */
  gear: PlayerGear[];
  updatedAt: Date | null;
  daysSinceUpdate: number | null;
};

export type GearRow = GearState & {
  uuid: string;
  name: string;
  rank: ClanRank;
  tags: string[];
};

export type GearFilter = {
  status: "all" | "unconfirmed" | "confirmed" | "missing" | "stale";
  /** EXBO's category, a whole kind such as "weapon", or empty for everything. */
  category: string;
  /** Only items of these ranks, or of any if there are none. */
  ranks: string[];
  minLevel: number;
  query: string;
};

export const NO_GEAR_FILTER: GearFilter = {
  status: "all",
  category: "",
  ranks: [],
  minLevel: 0,
  query: "",
};

const STATUS_CHECKS: Record<GearFilter["status"], (row: GearState) => boolean> =
  {
    all: () => true,
    unconfirmed: ({ gear }) => !gear.every(isConfirmed),
    confirmed: ({ gear }) => gear.some(isConfirmed),
    missing: ({ gear }) => gear.length === 0,
    stale: ({ daysSinceUpdate }) =>
      daysSinceUpdate !== null && daysSinceUpdate >= STALE_GEAR_DAYS,
  };

export const hasStatus = (row: GearState, status: GearFilter["status"]) =>
  STATUS_CHECKS[status](row);

/**
 * Players who have what is asked for, each with only the items that match. The search finds
 * either a nickname or tag, which keeps all of that player's items, or an item or artefact.
 */
export function filterGear(rows: GearRow[], filter: GearFilter): GearRow[] {
  const { status, category, ranks, minLevel, query } = filter;
  const search = foldText(query);
  const isAboutConfirmation =
    status === "confirmed" || status === "unconfirmed";
  const isAboutItems =
    isAboutConfirmation ||
    Boolean(category) ||
    ranks.length > 0 ||
    minLevel > 0;

  return rows.flatMap((row) => {
    if (!hasStatus(row, status)) return [];
    const isNamed = [row.name, ...row.tags].some((text) =>
      foldText(text).includes(search),
    );
    const gear = row.gear.filter(
      (item) =>
        (!isAboutConfirmation ||
          isConfirmed(item) === (status === "confirmed")) &&
        (!category || item.category === category || item.kind === category) &&
        (ranks.length === 0 || ranks.includes(item.rank)) &&
        item.level >= minLevel &&
        (isNamed ||
          [item, ...item.artefacts].some(({ name }) =>
            foldText(name).includes(search),
          )),
    );
    const isFound = gear.length > 0 || (isNamed && !isAboutItems);
    return isFound ? [{ ...row, gear }] : [];
  });
}
