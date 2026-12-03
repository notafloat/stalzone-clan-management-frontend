import type { GearRow } from "@/lib/gear/clan-gear";
import type { ClanRank } from "@/lib/stalzone/types";

export type SquadMember = {
  name: string;
  rank: ClanRank;
  tags: string[];
  /** Only for officers and above, who form the squads. Null if it couldn't be loaded. */
  gear: GearRow | null;
};

/** Undefined for guests, who aren't in the clan. */
export type FindMember = (name: string) => SquadMember | undefined;
