import { useMemo } from "react";
import { FilterChip } from "@/components/ui/FilterChip";
import { Icon } from "@/components/ui/Icon";
import { WARNING } from "@/components/ui/icons";
import { SearchField } from "@/components/ui/SearchField";
import { CHIP_ROW } from "@/components/ui/styles";
import {
  CLAN_RANKS,
  needsAttention,
  type MemberData,
} from "@/lib/members/members";
import type { AbsenceRules } from "@/lib/settings/settings";
import type { ClanRank } from "@/lib/stalzone/types";
import { RankIcon } from "./RankBadge";

export type RosterFilter = {
  /** Null is all of them. */
  rank: ClanRank | null;
  attentionOnly: boolean;
  /** A part of a nickname or a tag. */
  query: string;
};

export const NO_FILTER: RosterFilter = {
  rank: null,
  attentionOnly: false,
  query: "",
};

function countMembers(members: MemberData[], rules: AbsenceRules) {
  const byRank: Partial<Record<ClanRank, number>> = {};
  let attention = 0;
  for (const member of members) {
    byRank[member.rank] = (byRank[member.rank] ?? 0) + 1;
    if (needsAttention(member, rules)) attention++;
  }
  return { byRank, attention };
}

export function MembersFilter({
  members,
  rules,
  filter,
  onChange,
}: {
  /** The full list rather than the filtered one, so the counts stay stable. */
  members: MemberData[];
  rules: AbsenceRules;
  filter: RosterFilter;
  onChange: (filter: RosterFilter) => void;
}) {
  const { byRank, attention } = useMemo(
    () => countMembers(members, rules),
    [members, rules],
  );
  const { rank, attentionOnly, query } = filter;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <SearchField
        label="Ник или пометка"
        value={query}
        onChange={(next) => onChange({ ...filter, query: next })}
        className="medium:max-w-80"
      />
      <div role="group" aria-label="Фильтры" className={CHIP_ROW}>
        <FilterChip
          count={members.length}
          isSelected={rank === null}
          onClick={() => onChange({ ...filter, rank: null })}
        >
          Все
        </FilterChip>
        {CLAN_RANKS.map(({ id, label }) => (
          <FilterChip
            key={id}
            icon={<RankIcon rank={id} />}
            count={byRank[id] ?? 0}
            isSelected={rank === id}
            // A second click takes the filter away.
            onClick={() =>
              onChange({ ...filter, rank: rank === id ? null : id })
            }
          >
            {label}
          </FilterChip>
        ))}
        <span
          aria-hidden
          className="mx-1 h-6 w-px flex-none bg-outline-variant medium:hidden"
        />
        <FilterChip
          icon={<Icon path={WARNING} size={18} className="text-warning" />}
          count={attention}
          isSelected={attentionOnly}
          onClick={() => onChange({ ...filter, attentionOnly: !attentionOnly })}
        >
          Требуют внимания
        </FilterChip>
      </div>
    </div>
  );
}
