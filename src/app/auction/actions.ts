"use server";

import { refresh } from "next/cache";
import { isArtefact } from "@/lib/auction/auction";
import { findAuctionItem } from "@/lib/auction/catalog";
import { recordView, setFavorite, syncOpenedItem } from "@/lib/auction/store";
import { getDb } from "@/lib/db/client";
import { getCurrentMembership } from "@/lib/members/roster";

/** Sales this fresh are what the API would say anyway. */
const MIN_INTERVAL_MS = 60 * 1000;
/** Each takes several seconds, even when they are asked for together. */
const MAX_PAGES = 3;
/** Upgraded artefacts are the dearest, so the filter by level needs all the lots. */
const MAX_ARTEFACT_LOT_PAGES = 5;

export type AuctionSyncResult = "updated" | "fresh" | "failed";

/** Asks the API for an item's newest sales and its lots, as a member opened it. */
export async function syncAuctionItem(
  itemId: string,
): Promise<AuctionSyncResult> {
  const { session } = await getCurrentMembership(
    `/auction/${encodeURIComponent(itemId)}`,
  );
  const db = getDb();
  if (!db || typeof itemId !== "string") return "failed";
  // Only items of the game, so that nobody can fill the database with others.
  const item = await findAuctionItem(itemId);
  if (!item) return "failed";
  if (session.characterId) {
    await recordView(db, session.characterId, itemId).catch((error) =>
      console.error("Could not remember the view:", error),
    );
  }
  const result = await syncOpenedItem(db, itemId, {
    minIntervalMs: MIN_INTERVAL_MS,
    maxPages: MAX_PAGES,
    maxLotPages: isArtefact(item) ? MAX_ARTEFACT_LOT_PAGES : 1,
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

/** Adds the item to the member's favourites, or takes it out. False if that failed. */
export async function saveFavorite(
  itemId: string,
  isWanted: boolean,
): Promise<boolean> {
  const { session } = await getCurrentMembership(
    `/auction/${encodeURIComponent(itemId)}`,
  );
  const db = getDb();
  if (
    !db ||
    !session.characterId ||
    typeof itemId !== "string" ||
    typeof isWanted !== "boolean" ||
    !(await findAuctionItem(itemId))
  ) {
    return false;
  }
  const ok = await setFavorite(db, session.characterId, itemId, isWanted).then(
    () => true,
    (error) => {
      console.error("Could not save the favourite:", error);
      return false;
    },
  );
  refresh();
  return ok;
}
