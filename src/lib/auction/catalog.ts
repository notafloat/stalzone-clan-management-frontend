import "server-only";
import { fetchGearFile } from "@/lib/gear/data";
import type { AuctionItem } from "./auction";
import { parseAuctionListing } from "./listing";

const DAY_SECONDS = 24 * 60 * 60;
/** A list with fewer items than this is broken, not a smaller game. */
const MIN_ITEMS = 500;

/** EXBO updates the list with every patch. Empty if it can't be had. */
export async function getAuctionCatalog(): Promise<AuctionItem[]> {
  const res = await fetchGearFile("listing.json", DAY_SECONDS);
  const items = res ? parseAuctionListing(await res.json()) : [];
  return items.length >= MIN_ITEMS ? items : [];
}

export async function findAuctionItem(id: string) {
  return (await getAuctionCatalog()).find((item) => item.id === id) ?? null;
}
