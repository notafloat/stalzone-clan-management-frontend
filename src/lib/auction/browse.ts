import { GEAR_RANKS, rankOrder } from "@/lib/gear/gear";
import { formatPrice, type AuctionItem } from "./auction";
import { classesOf, classLabel, isInGroup, ITEM_GROUPS } from "./groups";

/** How an item sells, from the weekly measurement. */
export type ItemActivity = {
  salesPerDay: number;
  turnoverPerDay: number;
  /** The median for one. Null if there were no sales, or it hasn't been measured yet. */
  unitPrice: number | null;
};

/** The price and how often it sells, for an item's card. */
export function salesNote(sold: ItemActivity | undefined) {
  if (!sold) return "ещё не измерено";
  if (sold.salesPerDay === 0) return "за месяц не продавался";
  const { salesPerDay } = sold;
  const perDay =
    salesPerDay < 0.1
      ? "реже 0,1 в день"
      : `≈ ${salesPerDay.toLocaleString("ru-RU", {
          maximumFractionDigits: salesPerDay < 10 ? 1 : 0,
        })} в день`;
  return sold.unitPrice === null
    ? perDay
    : `${formatPrice(sold.unitPrice)} ₽ · ${perDay}`;
}

export const SORT_LABELS = {
  turnover: "По обороту",
  sales: "По числу продаж",
  cheap: "Сначала дешёвые",
  dear: "Сначала дорогие",
  rank: "Сначала высокий ранг",
  "rank-low": "Сначала низкий ранг",
  class: "По классу",
  name: "По названию",
} as const;
export type ItemSort = keyof typeof SORT_LABELS;

/** Each list's sorts, the default one first. */
export const AUCTION_SORTS: ItemSort[] = [
  "turnover",
  "sales",
  "cheap",
  "dear",
  "rank",
  "name",
];
export const DIRECTORY_SORTS: ItemSort[] = [
  "rank",
  "rank-low",
  "class",
  "name",
];

export const SALES_FILTERS = [
  { id: "some", label: "Есть продажи" },
  { id: "1", label: "От 1 в день" },
  { id: "10", label: "От 10 в день" },
  { id: "50", label: "От 50 в день" },
] as const;

/** What a list shows, as its address has it. Null is no filter. */
export type Browse = {
  group: string | null;
  class: string | null;
  rank: string | null;
  sort: ItemSort | null;
  from: number | null;
  to: number | null;
  sales: string | null;
  /** How many items, if more than the first page. */
  show: number | null;
};

export type BrowseSearchParams = Promise<
  Record<string, string | string[] | undefined>
>;

/** A positive number only: anything else in the address is ignored. */
const positive = (text: string | null) => {
  const value = Number(text);
  return text && Number.isFinite(value) && value > 0 ? value : null;
};

export function parseBrowse(
  params: Awaited<BrowseSearchParams>,
  sorts: ItemSort[],
): Browse {
  const get = (name: keyof Browse) => {
    const value = params[name];
    return (Array.isArray(value) ? value[0] : value) || null;
  };
  const group = get("group");
  const rank = get("rank");
  const sales = get("sales");
  const show = positive(get("show"));
  return {
    group: ITEM_GROUPS.some(({ id }) => id === group) ? group : null,
    class: get("class"),
    rank: GEAR_RANKS.some(({ id }) => id === rank) ? rank : null,
    sort: sorts.find((sort) => sort === get("sort")) ?? null,
    from: positive(get("from")),
    to: positive(get("to")),
    sales: SALES_FILTERS.some(({ id }) => id === sales) ? sales : null,
    show: show && Math.ceil(show),
  };
}

/** The same list with some of it changed. Starts from its first page again, unless told otherwise. */
export function browseHref(
  basePath: string,
  browse: Browse,
  change: Partial<Browse>,
) {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries({
    ...browse,
    show: null,
    ...change,
  })) {
    if (value !== null) query.set(name, `${value}`);
  }
  return query.size > 0 ? `${basePath}?${query}` : basePath;
}

/** "1 500 000", "1,5 млн", "200к", "2кк". Null if it isn't a price. */
export function parsePrice(text: string) {
  const match = text
    .toLowerCase()
    .replace(/\s/g, "")
    .match(/^(\d+(?:[.,]\d+)?)(кк|kk|млн\.?|m|к|k|тыс\.?)?$/);
  if (!match) return null;
  const [, digits, unit] = match;
  const size = !unit ? 1 : /^(к|k|тыс\.?)$/.test(unit) ? 1e3 : 1e6;
  // Without the rest that 1.1 × 1e6 leaves in binary.
  const value = Number((Number(digits.replace(",", ".")) * size).toFixed(4));
  return value > 0 ? value : null;
}

const compareNames = (a: AuctionItem, b: AuctionItem) =>
  a.name.localeCompare(b.name, "ru");

/** Filters and sorts the catalogue, and tells which classes and ranks there are to choose from. */
export function browseItems(
  catalog: AuctionItem[],
  browse: Browse,
  sort: ItemSort,
  activity: ReadonlyMap<string, ItemActivity> = new Map(),
) {
  const group = ITEM_GROUPS.find(({ id }) => id === browse.group);
  const inGroup = group
    ? catalog.filter((item) => isInGroup(item, group))
    : catalog;
  // Of all the items together there would be dozens of classes.
  const classes = group ? classesOf(inGroup) : [];
  const className = classes.find((name) => name === browse.class) ?? null;
  const inClass = className
    ? inGroup.filter(({ category }) => classLabel(category) === className)
    : inGroup;
  const ranks = GEAR_RANKS.filter(({ id }) =>
    inClass.some((item) => item.rank === id),
  );
  const rank = ranks.find(({ id }) => id === browse.rank)?.id ?? null;

  const minSales = browse.sales === "some" ? 0 : Number(browse.sales);
  const items = inClass.filter((item) => {
    if (rank && item.rank !== rank) return false;
    const sold = activity.get(item.id);
    if (browse.sales) {
      const perDay = sold?.salesPerDay ?? 0;
      if (perDay === 0 || perDay < minSales) return false;
    }
    if (browse.from === null && browse.to === null) return true;
    const price = sold?.unitPrice ?? null;
    return (
      price !== null &&
      price >= (browse.from ?? 0) &&
      price <= (browse.to ?? Infinity)
    );
  });

  /** Smaller first. Null goes last whichever way. */
  const sortValue = (item: AuctionItem) => {
    const sold = activity.get(item.id);
    switch (sort) {
      case "turnover":
        return sold ? -sold.turnoverPerDay : null;
      case "sales":
        return sold ? -sold.salesPerDay : null;
      case "cheap":
        return sold?.unitPrice ?? null;
      case "dear":
        return sold?.unitPrice ? -sold.unitPrice : null;
      case "rank":
        return -rankOrder(item.rank);
      case "rank-low":
        return rankOrder(item.rank);
      default:
        return 0;
    }
  };
  const sorted = items
    .map((item) => ({ item, value: sortValue(item) }))
    .sort((a, b) => {
      if (a.value === null || b.value === null) {
        return (
          Number(a.value === null) - Number(b.value === null) ||
          compareNames(a.item, b.item)
        );
      }
      return (
        a.value - b.value ||
        (sort === "class"
          ? classLabel(a.item.category).localeCompare(
              classLabel(b.item.category),
              "ru",
            )
          : 0) ||
        compareNames(a.item, b.item)
      );
    })
    .map(({ item }) => item);

  return {
    group: group ?? null,
    classes,
    ranks,
    items: sorted,
    // A class or rank the group doesn't have is no filter.
    browse: { ...browse, class: className, rank },
  };
}
