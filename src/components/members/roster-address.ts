import { CLAN_RANKS } from "@/lib/members/members";
import {
  INITIAL_SORT,
  type SortKey,
  type SortState,
} from "@/lib/members/roster-sort";
import type { RosterFilter } from "./MembersFilter";

const SORT_KEYS: SortKey[] = [
  "name",
  "rank",
  "lastLogin",
  "activity",
  "attendance",
  "daysInClan",
];

/** The filters and the sorting from the address. Anything unknown in it is ignored. */
export function rosterFromAddress(params: URLSearchParams) {
  const rank = params.get("rank");
  const [key, dir] = (params.get("sort") ?? "").split(".");
  const filter: RosterFilter = {
    rank: CLAN_RANKS.find(({ id }) => id === rank)?.id ?? null,
    attentionOnly: params.get("filter") === "attention",
    query: params.get("q") ?? "",
  };
  const sort: SortState = SORT_KEYS.includes(key as SortKey)
    ? { key: key as SortKey, dir: dir === "desc" ? "desc" : "asc" }
    : INITIAL_SORT;
  return { filter, sort };
}

/**
 * Keeps them in the address without a step in the history, so the way back from a profile
 * finds the roster as it was left. Its other parameters stay.
 */
export function writeRosterAddress(filter: RosterFilter, sort: SortState) {
  const params = new URLSearchParams(window.location.search);
  const set = (name: string, value: string | null) => {
    if (value) params.set(name, value);
    else params.delete(name);
  };
  set("rank", filter.rank);
  set("filter", filter.attentionOnly ? "attention" : null);
  set("q", filter.query.trim() ? filter.query : null);
  const isInitial =
    sort.key === INITIAL_SORT.key && sort.dir === INITIAL_SORT.dir;
  set("sort", isInitial ? null : `${sort.key}.${sort.dir}`);
  const query = params.toString();
  window.history.replaceState(
    null,
    "",
    query ? `?${query}` : window.location.pathname,
  );
}
