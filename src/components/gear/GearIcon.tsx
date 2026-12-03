import Image from "next/image";
import { gearIconPath, rankColor, type GearItem } from "@/lib/gear/gear";

/** Pale and lit from behind, because most pictures are nearly black and the colours very strong. */
const rankGlow = (rank: string) =>
  `radial-gradient(circle at 50% 45%, color-mix(in oklab, ${rankColor(rank)} 25%, var(--gear-light)), color-mix(in oklab, ${rankColor(rank)} 45%, var(--surface)))`;

/**
 * On the colour of the item's rank, as in the game. Not optimised: the pictures are small
 * already, and the server has little CPU to spare.
 */
export function GearIcon({ item }: { item: GearItem }) {
  return (
    <Image
      src={gearIconPath(item)}
      alt=""
      width={40}
      height={40}
      unoptimized
      style={{ backgroundImage: rankGlow(item.rank) }}
      className="size-10 flex-none rounded-[5px] object-contain p-0.5"
    />
  );
}
