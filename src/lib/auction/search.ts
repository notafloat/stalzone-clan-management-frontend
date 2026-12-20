import { foldText } from "@/lib/fold";
import { auctionCategoryLabel, type AuctionItem } from "./auction";

let catalog: Promise<AuctionItem[]> | undefined;

/** Every item of the game, loaded once for all the searches on the site. */
export function loadCatalog() {
  catalog ??= fetch("/api/auction/items")
    .then(async (response) => {
      if (!response.ok) throw new Error(`Items: ${response.status}`);
      return ((await response.json()) as { items: AuctionItem[] }).items;
    })
    .catch((error) => {
      catalog = undefined;
      throw error;
    });
  return catalog;
}

type Entry = { item: AuctionItem; name: string; text: string };

export const indexItems = (items: AuctionItem[]): Entry[] =>
  items.map((item) => {
    const name = foldText(item.name);
    return {
      item,
      name,
      text: `${name} ${foldText(auctionCategoryLabel(item.category))}`,
    };
  });

export const foldWords = (query: string) =>
  query
    .split(/\s+/)
    .map((word) => foldText(word))
    .filter(Boolean);

/** Every word in the name first, then those that only match with the class. */
export function searchItems(index: Entry[], query: string) {
  const words = foldWords(query);
  if (words.length === 0) return [];
  const byName: AuctionItem[] = [];
  const byClass: AuctionItem[] = [];
  for (const { item, name, text } of index) {
    if (words.every((word) => name.includes(word))) byName.push(item);
    else if (words.every((word) => text.includes(word))) byClass.push(item);
  }
  const startsFirst = (a: AuctionItem, b: AuctionItem) =>
    Number(!foldText(a.name).startsWith(words[0])) -
    Number(!foldText(b.name).startsWith(words[0]));
  return [...byName.sort(startsFirst), ...byClass];
}
