import type { ReportRow } from "@/lib/kv/report";
import { countActive, type DayStatus } from "./activity";
import { RANK_BY_ID, type MemberData } from "./members";

/** A player with what the roster shows besides the profile. */
export type RosterMember = MemberData & {
  /** On each of the last days. Null if it couldn't be read. */
  activity: DayStatus[] | null;
  /** At recent clan wars. Null for who was in none. */
  wars: Pick<ReportRow, "wars" | "attendance" | "noReason"> | null;
};

/** `pos` is the place in the full roster, so it doesn't change when filtering. */
export type RosterRow = RosterMember & { pos: number };

export type SortKey =
  "name" | "rank" | "lastLogin" | "activity" | "attendance" | "daysInClan";

export type SortState = { key: SortKey; dir: "asc" | "desc" };

const UNKNOWN_RANK_ORDER = 99;

/** null means unknown, which always sorts last. */
const SORT_VALUES: Record<SortKey, (row: RosterRow) => string | number | null> =
  {
    name: (row) => row.name,
    rank: (row) => RANK_BY_ID[row.rank]?.order ?? UNKNOWN_RANK_ORDER,
    lastLogin: (row) => row.lastLogin?.getTime() ?? null,
    activity: (row) => row.activity && countActive(row.activity).active,
    attendance: (row) => row.wars?.attendance ?? null,
    daysInClan: (row) => row.daysInClan,
  };

/** The first way a column sorts: what is most useful to see first. */
const FIRST_DIR: Record<SortKey, SortState["dir"]> = {
  name: "asc",
  rank: "asc",
  lastLogin: "desc",
  activity: "desc",
  attendance: "desc",
  daysInClan: "desc",
};

/** The order of the roster itself. */
export const INITIAL_SORT: SortState = { key: "rank", dir: "asc" };

/** For a list without columns to click. */
export const SORT_OPTIONS: { label: string; sort: SortState }[] = [
  { label: "По званию", sort: INITIAL_SORT },
  { label: "По нику", sort: { key: "name", dir: "asc" } },
  { label: "Недавно заходили", sort: { key: "lastLogin", dir: "desc" } },
  { label: "Давно не заходили", sort: { key: "lastLogin", dir: "asc" } },
  { label: "Самые активные", sort: { key: "activity", dir: "desc" } },
  { label: "Лучшая явка на КВ", sort: { key: "attendance", dir: "desc" } },
  { label: "Дольше в клане", sort: { key: "daysInClan", dir: "desc" } },
  { label: "Новые в клане", sort: { key: "daysInClan", dir: "asc" } },
];

export function toggleSort(current: SortState, key: SortKey): SortState {
  if (current.key !== key) return { key, dir: FIRST_DIR[key] };
  return { key, dir: current.dir === "asc" ? "desc" : "asc" };
}

function compareValues(a: string | number, b: string | number) {
  return typeof a === "string" && typeof b === "string"
    ? a.localeCompare(b, "ru", { sensitivity: "base" })
    : (a as number) - (b as number);
}

/** Ties keep roster order, and unknown values go last in both directions. */
export function sortRows(rows: RosterRow[], { key, dir }: SortState) {
  const sortValue = SORT_VALUES[key];
  const sign = dir === "asc" ? 1 : -1;

  return [...rows].sort((a, b) => {
    const x = sortValue(a);
    const y = sortValue(b);
    if (x === null || y === null) {
      return (x === null ? 1 : 0) - (y === null ? 1 : 0) || a.pos - b.pos;
    }
    return compareValues(x, y) * sign || a.pos - b.pos;
  });
}
