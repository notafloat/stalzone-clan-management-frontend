import type { AuctionItem } from "@/lib/auction/auction";
import { createStoredList } from "@/lib/stored-list";
import { isComparable, MAX_COMPARED } from "./compare";

/** Enough to tell what it can be compared with. */
type Compared = Pick<AuctionItem, "id" | "category">;

const stored = createStoredList<Compared>("compare", (value) =>
  (value as Partial<Compared>[])
    .filter(
      (one): one is Compared =>
        typeof one?.id === "string" && typeof one?.category === "string",
    )
    .slice(0, MAX_COMPARED),
);

export const saveCompared = (items: Compared[]) =>
  stored.save(items.map(({ id, category }) => ({ id, category })));

/** Takes the item away if it's there. One of another kind starts a new list. */
export function toggleCompared(item: Compared) {
  const list = stored.get();
  const others = list.filter(({ id }) => id !== item.id);
  saveCompared(
    others.length < list.length
      ? others
      : [...others.filter((other) => isComparable(other, item)), item].slice(
          -MAX_COMPARED,
        ),
  );
}

/** What is being gathered for a comparison, in this browser. Empty on the server. */
export const useCompareList = stored.useList;
