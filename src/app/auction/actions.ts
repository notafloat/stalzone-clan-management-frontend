"use server";

import { refresh } from "next/cache";
import { findAuctionItem } from "@/lib/auction/catalog";
import { syncOpenedItem } from "@/lib/auction/store";
import { getDb } from "@/lib/db/client";
import { getCurrentMembership } from "@/lib/members/roster";

/** Sales this fresh are what the API would say anyway. */
const MIN_INTERVAL_MS = 60 * 1000;
/** Each takes several seconds, even when they are asked for together. */
const MAX_PAGES = 3;

export type AuctionSyncResult = "updated" | "fresh" | "failed";

/** Asks the API for an item's newest sales and its lots, as a member opened it. */
export async function syncAuctionItem(
  itemId: string,
): Promise<AuctionSyncResult> {
  await getCurrentMembership(`/auction/${encodeURIComponent(itemId)}`);
  const db = getDb();
  // Only items of the game, so that nobody can fill the database with others.
  if (!db || typeof itemId !== "string" || !(await findAuctionItem(itemId))) {
    return "failed";
  }
  const result = await syncOpenedItem(db, itemId, {
    minIntervalMs: MIN_INTERVAL_MS,
    maxPages: MAX_PAGES,
  }).then(
    (didSync): AuctionSyncResult => (didSync ? "updated" : "fresh"),
    (error): AuctionSyncResult => {
      console.error(`Could not sync the auction for ${itemId}:`, error);
      return "failed";
    },
  );
  refresh();
  return result;
}
