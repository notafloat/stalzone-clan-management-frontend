import type { AuctionItem } from "./auction";

const DATA_PATH = /^\/items\/([a-z_]+(?:\/[a-z_]+)?)\/([a-z0-9]+)\.json$/;

/** Every item of EXBO's list. Some can't be sold; their history is simply empty. */
export function parseAuctionListing(listing: unknown): AuctionItem[] {
  if (!Array.isArray(listing)) return [];
  return listing.flatMap((value: unknown) => {
    const { data, name, color } = (value ?? {}) as {
      data?: unknown;
      name?: { lines?: { ru?: unknown } };
      color?: unknown;
    };
    const path = typeof data === "string" ? data.match(DATA_PATH) : null;
    const text = name?.lines?.ru;
    if (!path || typeof text !== "string" || !text.trim()) return [];
    return [
      {
        id: path[2],
        category: path[1],
        name: text.trim(),
        rank: typeof color === "string" ? color : "DEFAULT",
      },
    ];
  });
}
