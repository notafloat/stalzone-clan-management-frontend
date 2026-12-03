import { gearKind, type CatalogItem } from "./gear";

/** "/items/weapon/pistol/969mq.json": the category, then the item's code. */
const DATA_PATH = /^\/items\/([a-z_]+(?:\/[a-z_]+)*)\/([a-z0-9]+)\.json$/;
const ITEM_KEY = /^item\.(wpn|melee|arm|cont|bag)\.(.+)\.name$/;
const SKIN_KEY =
  /^item\.(?:motif|style)\.(wpn|melee|arm|cont|bag)\.(.+)\.name$/;
/** The oldest melee weapons have a number for a key, but their skins don't. */
const NUMBERED_KEYS: Record<string, string> = {
  "item.21001.name": "item.melee.6x4.name",
  "item.21008.name": "item.melee.jagd.name",
};

type Entry = {
  category: string;
  id: string;
  key: string;
  name: string;
  rank: string;
};

function parseEntry(value: unknown): Entry[] {
  const { data, name, color } = (value ?? {}) as {
    data?: unknown;
    name?: { key?: unknown; lines?: { ru?: unknown } };
    color?: unknown;
  };
  const path = typeof data === "string" ? data.match(DATA_PATH) : null;
  const text = name?.lines?.ru;
  if (!path || typeof text !== "string" || !text.trim()) return [];
  return [
    {
      category: path[1],
      id: path[2],
      key: typeof name?.key === "string" ? name.key : "",
      name: text.trim(),
      rank: typeof color === "string" ? color : "DEFAULT",
    },
  ];
}

/** A skin's key is its item's key with the skin's own words added: "hk417_mt" belongs to "hk417". */
function itemOfSkin(
  group: string,
  skin: string,
  byKey: Map<string, CatalogItem>,
) {
  const words = skin.split("_");
  while (words.length > 0) {
    const item = byKey.get(`${group}.${words.join("_")}`);
    if (item) return item;
    words.pop();
  }
  return undefined;
}

/**
 * Picks the gear and artefacts out of EXBO's list of all items. A skin replaces the name the
 * game shows, so each item also gets the names of its skins.
 */
export function parseListing(listing: unknown): CatalogItem[] {
  const entries = Array.isArray(listing) ? listing.flatMap(parseEntry) : [];
  const items: CatalogItem[] = [];
  const byKey = new Map<string, CatalogItem>();
  for (const { category, id, key, name, rank } of entries) {
    const kind = gearKind(category);
    if (!kind) continue;
    const item = { id, kind, category, name, rank, aliases: [] };
    items.push(item);
    const match = (NUMBERED_KEYS[key] ?? key).match(ITEM_KEY);
    if (match) byKey.set(`${match[1]}.${match[2]}`, item);
  }
  for (const { key, name } of entries) {
    const match = key.match(SKIN_KEY);
    const item = match && itemOfSkin(match[1], match[2], byKey);
    if (item && name !== item.name && !item.aliases.includes(name)) {
      item.aliases.push(name);
    }
  }
  return items;
}
