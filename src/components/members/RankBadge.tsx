import { Icon } from "@/components/ui/Icon";
import {
  CROWN,
  MILITARY_TECH,
  REMOVE,
  STAR,
  STAT_1,
  STAT_2,
  STAT_3,
} from "@/components/ui/icons";
import { isOfficerRank, PLAIN_BADGE, RANK_BY_ID } from "@/lib/members/members";
import type { ClanRank } from "@/lib/stalzone/types";

const RANK_ICONS: Record<ClanRank, string> = {
  LEADER: CROWN,
  COLONEL: MILITARY_TECH,
  OFFICER: STAR,
  SERGEANT: STAT_3,
  SOLDIER: STAT_2,
  COMMONER: STAT_1,
  RECRUIT: REMOVE,
};

/** The sign of a rank, in its colour. */
export function RankIcon({
  rank,
  size = 18,
}: {
  rank: ClanRank;
  size?: number;
}) {
  return (
    <Icon
      path={RANK_ICONS[rank] ?? REMOVE}
      size={size}
      color={RANK_BY_ID[rank]?.color}
    />
  );
}

/** The same on the rank's own background: officers and above have it filled with their colour. */
const ContainedIcon = ({ rank, size }: { rank: ClanRank; size: number }) =>
  isOfficerRank(rank) ? (
    <Icon path={RANK_ICONS[rank]} size={size} />
  ) : (
    <RankIcon rank={rank} size={size} />
  );

const AVATAR_SIZES = {
  small: { box: "size-10", icon: 24 },
  large: { box: "size-14", icon: 32 },
};

/** A player's picture: the API has none, so it's the sign of their rank. */
export function RankAvatar({
  rank,
  size = "small",
}: {
  rank: ClanRank;
  size?: keyof typeof AVATAR_SIZES;
}) {
  const { box, icon } = AVATAR_SIZES[size];
  return (
    <span
      aria-hidden
      className={`grid flex-none place-items-center rounded-full ${box} ${RANK_BY_ID[rank]?.badge ?? PLAIN_BADGE}`}
    >
      <ContainedIcon rank={rank} size={icon} />
    </span>
  );
}

export function RankBadge({ rank }: { rank: ClanRank }) {
  const info = RANK_BY_ID[rank];
  return (
    <span
      className={`inline-flex h-6 flex-none items-center gap-1 rounded-full pr-2.5 pl-1.5 text-label-medium whitespace-nowrap ${
        info?.badge ?? PLAIN_BADGE
      }`}
    >
      <ContainedIcon rank={rank} size={16} />
      {info?.label ?? rank}
    </span>
  );
}
