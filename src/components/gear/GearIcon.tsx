import Image from "next/image";
import { gearIconPath, rankColor, type GearItem } from "@/lib/gear/gear";

/** Pale and lit from behind, because most pictures are nearly black and the colours very strong. */
const rankGlow = (rank: string) =>
  `radial-gradient(circle at 50% 45%, color-mix(in oklab, ${rankColor(rank)} 25%, var(--gear-light)), color-mix(in oklab, ${rankColor(rank)} 45%, var(--md-sys-color-surface-container-low)))`;

/**
 * On the colour of the item's rank, as in the game. Not optimised: the pictures are small
 * already, and the server has little CPU to spare.
 */
export function GearIcon({
  item,
  size = 40,
}: {
  item: Pick<GearItem, "category" | "id" | "rank">;
  size?: number;
}) {
  return (
    <Image
      src={gearIconPath(item)}
      alt=""
      width={size}
      height={size}
      unoptimized
      style={{
        backgroundImage: rankGlow(item.rank),
        width: size,
        height: size,
      }}
      className="flex-none rounded-sm object-contain p-0.5"
    />
  );
}
