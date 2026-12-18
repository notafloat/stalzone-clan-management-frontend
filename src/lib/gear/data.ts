import "server-only";
import { GEAR_DATA_URL } from "@/lib/env";
import { gearKind } from "./gear";

/** An item's category and code, such as "weapon/pistol/969mq". Nothing else reaches the item database. */
const ITEM_PATH = /^([a-z_]+(?:\/[a-z_]+)?)\/([a-z0-9]+)$/;
const REQUEST_TIMEOUT_MS = 10_000;

/** Null for anything that isn't gear, unless any item will do, as for the auction's icons. */
export function parseItemPath(path: string[], { anyItem = false } = {}) {
  const [, category, id] = path.join("/").match(ITEM_PATH) ?? [];
  return category && (anyItem || gearKind(category)) ? { category, id } : null;
}

/** A file of EXBO's item database, kept for that long. Null if there is none. */
export async function fetchGearFile(path: string, cacheSeconds: number) {
  const res = await fetch(`${GEAR_DATA_URL}/${path}`, {
    next: { revalidate: cacheSeconds },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  }).catch(() => null);
  return res?.ok ? res : null;
}
