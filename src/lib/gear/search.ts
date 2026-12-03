import { foldText } from "@/lib/fold";
import { categoryLabel, type CatalogItem } from "./gear";

type IndexEntry = {
  item: CatalogItem;
  name: string;
  skins: string[];
  category: string;
};

/** Prepared once, as it's searched again with every letter typed. */
export const indexCatalog = (items: CatalogItem[]): IndexEntry[] =>
  items.map((item) => ({
    item,
    name: foldText(item.name),
    skins: item.aliases.map((skin) => foldText(skin)),
    category: foldText(categoryLabel(item)),
  }));

export type FoundItem = {
  item: CatalogItem;
  /** Set if this skin's name is what was found. */
  skin?: string;
};

/**
 * Items with every word of the query in their name, in a skin's name or in their class. The
 * name counts most. "Пулем" means machine guns rather than submachine guns, so next come the
 * classes that start with it.
 */
export function searchItems(index: IndexEntry[], query: string): FoundItem[] {
  const words = query
    .split(/\s+/)
    .map((word) => foldText(word))
    .filter(Boolean);
  const hasAllWords = (text: string) =>
    words.every((word) => text.includes(word));
  const groups: FoundItem[][] = [[], [], []];
  if (words.length === 0) return [];

  for (const { item, name, skins, category } of index) {
    if (hasAllWords(name)) {
      groups[0].push({ item });
    } else if (hasAllWords([name, ...skins, category].join(" "))) {
      const skin = item.aliases.find((_, i) => hasAllWords(skins[i]));
      groups[category.startsWith(words[0]) ? 1 : 2].push({ item, skin });
    }
  }
  return groups.flat();
}
