import "server-only";
import {
  and,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import {
  auctionActivity,
  auctionFavorites,
  auctionItems,
  auctionSales,
  auctionViews,
} from "@/lib/db/schema";
import { StalzoneError } from "@/lib/stalzone/client";
import {
  isArtefact,
  type AuctionDay,
  type AuctionItem,
  type AuctionLot,
} from "./auction";
import type { ItemActivity } from "./browse";
import { fetchLots, fetchSales, PAGE_SIZE, type Sale } from "./api";

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
/** How far back the tracker fills in an item's history. Newer sales are kept from then on. */
const HISTORY_DAYS = 90;
/** Older sales are deleted. */
const KEEP_DAYS = 365;
const TIME_ZONE = "Europe/Moscow";
const HOUR_MS = 60 * MINUTE_MS;
/** How many of the busiest items are tracked without anyone opening them. */
const BUSIEST_ITEMS = 40;
/** Fewer sales than this a day aren't worth tracking unasked, however dear. */
const MIN_BUSY_SALES_PER_DAY = 1;
/** Activity is the sales of this many days, measured again after that many. */
const ACTIVITY_DAYS = 30;
const MEASURE_EVERY_DAYS = 7;
/** All items get measured in under a day, and the week after spread out as they came. */
const MEASURE_PER_RUN = 24;
/** Requests at once. The API allows 400 a minute, and each takes seconds. */
const WORKERS = 4;
/** Pages of older sales an item gets before the next one has its turn. */
const PAGES_PER_TURN = 5;

export type AuctionState = typeof auctionItems.$inferSelect;

/** Whoever comes second, the page or the tracker, waits for the first. */
const running = new Map<string, Promise<unknown>>();

async function exclusively<T>(itemId: string, work: () => Promise<T>) {
  while (running.has(itemId)) await running.get(itemId)?.catch(() => {});
  const promise = work();
  running.set(itemId, promise);
  try {
    return await promise;
  } finally {
    running.delete(itemId);
  }
}

async function getState(db: Db, itemId: string) {
  const [state] = await db
    .select()
    .from(auctionItems)
    .where(eq(auctionItems.itemId, itemId));
  return state ?? null;
}

async function saveSales(db: Db, itemId: string, sales: Sale[]) {
  if (sales.length === 0) return;
  await db
    .insert(auctionSales)
    .values(sales.map((sale) => ({ itemId, ...sale })))
    .onConflictDoNothing();
}

const oldest = (sales: Sale[]) =>
  new Date(Math.min(...sales.map(({ soldAt }) => soldAt.getTime())));
const newest = (sales: Sale[]) =>
  new Date(Math.max(...sales.map(({ soldAt }) => soldAt.getTime())));

/**
 * Stores the sales since the newest one stored, up to `maxPages` pages of them. If there were
 * more, the older ones are left with a gap, and the tracker fills in from the newest down.
 */
async function syncNewest(db: Db, state: AuctionState, maxPages: number) {
  const { itemId, newestAt } = state;
  const reaches = (sales: Sale[]) =>
    sales.length < PAGE_SIZE ||
    (newestAt !== null && sales.some(({ soldAt }) => soldAt <= newestAt));

  const first = await fetchSales(itemId, 0);
  const pages = [first.sales];
  if (!reaches(first.sales) && maxPages > 1) {
    // Each answer takes seconds, so the rest are asked for together.
    const offsets = Array.from(
      { length: maxPages - 1 },
      (_, i) => (i + 1) * PAGE_SIZE,
    ).filter((offset) => offset < first.total);
    const rest = await Promise.all(
      offsets.map((offset) => fetchSales(itemId, offset)),
    );
    for (const { sales } of rest) {
      pages.push(sales);
      if (reaches(sales)) break;
    }
  }
  const sales = pages.flat();
  await saveSales(db, itemId, sales);

  const now = new Date();
  if (sales.length === 0) {
    // Nothing has ever sold.
    await db
      .update(auctionItems)
      .set({ syncedAt: now, isComplete: true })
      .where(eq(auctionItems.itemId, itemId));
    return;
  }
  const hasReached = reaches(pages[pages.length - 1]);
  const hasEnded =
    pages[pages.length - 1].length < PAGE_SIZE ||
    now.getTime() - oldest(sales).getTime() > HISTORY_DAYS * DAY_MS;
  await db
    .update(auctionItems)
    .set({
      syncedAt: now,
      newestAt: newest(sales),
      filledTo: hasReached && state.filledTo ? state.filledTo : oldest(sales),
      isComplete: hasReached && state.filledTo ? state.isComplete : hasEnded,
    })
    .where(eq(auctionItems.itemId, itemId));
}

/** One page further back than what is stored without a gap. False if there was nothing to do. */
async function fillOlder(db: Db, state: AuctionState) {
  const { itemId, filledTo } = state;
  if (!filledTo || state.isComplete) return false;
  // Everything from `filledTo` to the newest sale is stored, so that many sales come first.
  // Newer sales since push the rest further back, so that this page overlaps rather than skips.
  const [{ stored }] = await db
    .select({ stored: count() })
    .from(auctionSales)
    .where(
      and(eq(auctionSales.itemId, itemId), gte(auctionSales.soldAt, filledTo)),
    );
  const { sales } = await fetchSales(itemId, stored);
  await saveSales(db, itemId, sales);

  const reached = sales.length > 0 ? oldest(sales) : filledTo;
  const hasEnded = sales.length < PAGE_SIZE;
  const isFarEnough = Date.now() - reached.getTime() > HISTORY_DAYS * DAY_MS;
  await db
    .update(auctionItems)
    .set({
      filledTo: reached < filledTo ? reached : filledTo,
      isComplete: hasEnded || isFarEnough,
    })
    .where(eq(auctionItems.itemId, itemId));
  // Otherwise more than a page has sold since the newest sales were stored, and those come first.
  return reached < filledTo;
}

/** The cheapest lots, up to `maxPages` pages of them. */
async function syncLots(db: Db, itemId: string, maxPages: number) {
  const { total, lots: cheapest } = await fetchLots(itemId);
  const offsets = Array.from(
    { length: maxPages - 1 },
    (_, i) => (i + 1) * PAGE_SIZE,
  ).filter((offset) => offset < total);
  // Without one of the pages the first is still worth showing.
  const others = await Promise.all(
    offsets.map((offset) => fetchLots(itemId, offset)),
  ).catch((error) => {
    console.error(`Only got the cheapest lots of ${itemId}:`, error);
    return [];
  });
  const lots = [cheapest, ...others.map((page) => page.lots)].flat();
  await db
    .update(auctionItems)
    .set({ lots, lotCount: total, lotsAt: new Date() })
    .where(eq(auctionItems.itemId, itemId));
}

/** What a member who just opened the item should see. */
export async function syncOpenedItem(
  db: Db,
  itemId: string,
  {
    minIntervalMs,
    maxPages,
    maxLotPages,
  }: { minIntervalMs: number; maxPages: number; maxLotPages: number },
) {
  const now = new Date();
  await db
    .insert(auctionItems)
    .values({ itemId, viewedAt: now })
    .onConflictDoUpdate({
      target: auctionItems.itemId,
      set: { viewedAt: now },
    });

  return exclusively(itemId, async () => {
    const state = await getState(db, itemId);
    if (
      !state ||
      (state.syncedAt &&
        now.getTime() - state.syncedAt.getTime() < minIntervalMs)
    ) {
      return false;
    }
    await Promise.all([
      syncNewest(db, state, maxPages),
      syncLots(db, itemId, maxLotPages),
    ]);
    return true;
  });
}

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length / 2;
  return sorted.length === 0
    ? 0
    : sorted.length % 2
      ? sorted[Math.floor(middle)]
      : (sorted[middle - 1] + sorted[middle]) / 2;
};

/** From one page of the newest sales: enough to tell a busy item from a quiet one. */
async function measureActivity(db: Db, itemId: string) {
  const now = Date.now();
  const window = ACTIVITY_DAYS * DAY_MS;
  const { sales } = await fetchSales(itemId, 0).catch((error) => {
    // Some listed items aren't the auction's at all.
    if (error instanceof StalzoneError && error.status === 400) {
      return { sales: [] };
    }
    throw error;
  });
  const recent = sales.filter(({ soldAt }) => now - soldAt.getTime() < window);
  // A full page may reach back less far than the window.
  const covered =
    sales.length < PAGE_SIZE ? window : now - oldest(sales).getTime();
  const days = Math.max(Math.min(window, covered), HOUR_MS) / DAY_MS;
  const salesPerDay = recent.length / days;
  const activity = {
    measuredAt: new Date(now),
    salesPerDay,
    turnoverPerDay: salesPerDay * median(recent.map(({ price }) => price)),
    unitPrice:
      recent.length > 0
        ? median(recent.map(({ price, amount }) => price / amount))
        : null,
  };
  await db
    .insert(auctionActivity)
    .values({ itemId, ...activity })
    .onConflictDoUpdate({ target: auctionActivity.itemId, set: activity });
}

/** Items never measured first, then those measured longest ago; artefacts before the rest. */
async function idsToMeasure(db: Db, catalog: AuctionItem[], limit: number) {
  const measured = new Map(
    (
      await db
        .select({
          itemId: auctionActivity.itemId,
          measuredAt: auctionActivity.measuredAt,
          // Measured before prices were kept.
          lacksPrice: sql<boolean>`${auctionActivity.salesPerDay} > 0 and ${auctionActivity.unitPrice} is null`,
        })
        .from(auctionActivity)
    ).map(({ itemId, measuredAt, lacksPrice }) => [
      itemId,
      lacksPrice ? 0 : measuredAt.getTime(),
    ]),
  );
  const due = Date.now() - MEASURE_EVERY_DAYS * DAY_MS;
  return catalog
    .filter(({ id }) => (measured.get(id) ?? 0) < due)
    .sort(
      (a, b) =>
        (measured.get(a.id) ?? 0) - (measured.get(b.id) ?? 0) ||
        Number(!isArtefact(a)) - Number(!isArtefact(b)),
    )
    .slice(0, limit)
    .map(({ id }) => id);
}

/** Runs the tasks a few at a time, until there are none or the time is up. */
async function runTasks(
  queue: (() => Promise<void>)[],
  workers: number,
  hasTime: () => boolean,
) {
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (hasTime() && queue.length > 0) {
        await queue.shift()!().catch((error) =>
          console.error("Auction task failed:", error),
        );
      }
    }),
  );
}

/**
 * Measures how busy items are, then keeps the newest sales of the busiest items, members'
 * favourites and the items opened lately current, and fills in their history. Items take turns,
 * so that one long history doesn't hold up the rest.
 */
export async function trackAuction(
  db: Db,
  {
    catalog,
    budgetMs,
    viewedWithinMs,
    staleAfterMs,
  }: {
    /** Empty if the item list couldn't be had: then nothing is measured. */
    catalog: AuctionItem[];
    budgetMs: number;
    viewedWithinMs: number;
    staleAfterMs: number;
  },
) {
  const started = Date.now();
  // A request takes up to about ten seconds.
  const hasTime = () => Date.now() - started < budgetMs - 10_000;
  let requests = 0;

  const toMeasure = await idsToMeasure(db, catalog, MEASURE_PER_RUN);
  const favorites = await db
    .selectDistinct({ itemId: auctionFavorites.itemId })
    .from(auctionFavorites);
  // Kept whether anyone opens them or not.
  const kept = [
    ...new Set([
      ...(await getBusiestItems(db)).map(({ itemId }) => itemId),
      ...favorites.map(({ itemId }) => itemId),
    ]),
  ];
  if (kept.length > 0) {
    await db
      .insert(auctionItems)
      .values(kept.map((itemId) => ({ itemId })))
      .onConflictDoNothing();
  }

  const staleBefore = new Date(Date.now() - staleAfterMs);
  const states = await db
    .select({ itemId: auctionItems.itemId })
    .from(auctionItems)
    .where(
      and(
        or(
          gte(auctionItems.viewedAt, new Date(Date.now() - viewedWithinMs)),
          kept.length > 0 ? inArray(auctionItems.itemId, kept) : sql`false`,
        ),
        or(
          eq(auctionItems.isComplete, false),
          isNull(auctionItems.syncedAt),
          lt(auctionItems.syncedAt, staleBefore),
        ),
      ),
    )
    // What members are looking at comes first, then the histories that reach back least.
    .orderBy(
      sql`${auctionItems.viewedAt} desc nulls last`,
      sql`${auctionItems.filledTo} desc nulls first`,
    );

  const queue: (() => Promise<void>)[] = toMeasure.map((itemId) => async () => {
    await measureActivity(db, itemId);
    requests++;
  });
  // Every item gets its newest sales first, then they take turns at the older ones.
  const fillTurn = (itemId: string) => async () => {
    const hasMore = await exclusively(itemId, async () => {
      for (let page = 0; page < PAGES_PER_TURN; page++) {
        const state = await getState(db, itemId);
        if (!state || !hasTime() || !(await fillOlder(db, state))) {
          return false;
        }
        requests++;
      }
      return true;
    });
    if (hasMore) queue.push(fillTurn(itemId));
  };
  const syncTurn = (itemId: string) => async () => {
    await exclusively(itemId, async () => {
      const state = await getState(db, itemId);
      if (state && (!state.syncedAt || state.syncedAt < staleBefore)) {
        await syncNewest(db, state, 1);
        requests++;
      }
    });
  };
  queue.push(
    ...states.map(({ itemId }) => syncTurn(itemId)),
    ...states.map(({ itemId }) => fillTurn(itemId)),
  );
  await runTasks(queue, WORKERS, hasTime);

  await pruneSales(db);
  return { measured: toMeasure.length, items: states.length, requests };
}

let lastPrune = 0;

async function pruneSales(db: Db) {
  if (Date.now() - lastPrune < DAY_MS) return;
  lastPrune = Date.now();
  await db
    .delete(auctionSales)
    .where(lt(auctionSales.soldAt, new Date(Date.now() - KEEP_DAYS * DAY_MS)));
  await db
    .delete(auctionViews)
    .where(
      lt(auctionViews.viewedAt, new Date(Date.now() - KEEP_DAYS * DAY_MS)),
    );
}

export const getAuctionState = getState;

/** Remembers that a member opened an item, for their own list. */
export async function recordView(db: Db, characterId: string, itemId: string) {
  const viewedAt = new Date();
  await db
    .insert(auctionViews)
    .values({ characterId, itemId, viewedAt })
    .onConflictDoUpdate({
      target: [auctionViews.characterId, auctionViews.itemId],
      set: { viewedAt },
    });
}

/** A member's favourite items, the last added first. */
export async function getFavorites(db: Db, characterId: string) {
  return db
    .select({ itemId: auctionFavorites.itemId })
    .from(auctionFavorites)
    .where(eq(auctionFavorites.characterId, characterId))
    .orderBy(desc(auctionFavorites.addedAt));
}

export async function isFavorite(db: Db, characterId: string, itemId: string) {
  const [row] = await db
    .select({ itemId: auctionFavorites.itemId })
    .from(auctionFavorites)
    .where(
      and(
        eq(auctionFavorites.characterId, characterId),
        eq(auctionFavorites.itemId, itemId),
      ),
    );
  return Boolean(row);
}

export async function setFavorite(
  db: Db,
  characterId: string,
  itemId: string,
  isWanted: boolean,
) {
  if (isWanted) {
    await db
      .insert(auctionFavorites)
      .values({ characterId, itemId, addedAt: new Date() })
      .onConflictDoNothing();
  } else {
    await db
      .delete(auctionFavorites)
      .where(
        and(
          eq(auctionFavorites.characterId, characterId),
          eq(auctionFavorites.itemId, itemId),
        ),
      );
  }
}

/** The items a member opened last, for the auction's first page. */
export async function getRecentItems(
  db: Db,
  characterId: string,
  limit: number,
) {
  return db
    .select({ itemId: auctionViews.itemId })
    .from(auctionViews)
    .where(eq(auctionViews.characterId, characterId))
    .orderBy(desc(auctionViews.viewedAt))
    .limit(limit);
}

/**
 * The items tracked without being opened: the most money changing hands, from those busy enough
 * to be worth it.
 */
export async function getBusiestItems(db: Db) {
  return db
    .select({
      itemId: auctionActivity.itemId,
      salesPerDay: auctionActivity.salesPerDay,
    })
    .from(auctionActivity)
    .where(gte(auctionActivity.salesPerDay, MIN_BUSY_SALES_PER_DAY))
    .orderBy(desc(auctionActivity.turnoverPerDay))
    .limit(BUSIEST_ITEMS);
}

/** How every item measured so far sells, or only the given ones, by id. */
export async function getActivity(
  db: Db,
  ids?: string[],
): Promise<ReadonlyMap<string, ItemActivity>> {
  const rows = await db
    .select({
      itemId: auctionActivity.itemId,
      salesPerDay: auctionActivity.salesPerDay,
      turnoverPerDay: auctionActivity.turnoverPerDay,
      unitPrice: auctionActivity.unitPrice,
    })
    .from(auctionActivity)
    .where(ids && inArray(auctionActivity.itemId, ids));
  return new Map(rows.map(({ itemId, ...activity }) => [itemId, activity]));
}

/** Each day from `since`, for all sales and for each grade. */
export async function getAuctionDays(
  db: Db,
  itemId: string,
  since: Date,
): Promise<AuctionDay[]> {
  const day = sql<string>`to_char(${auctionSales.soldAt} at time zone ${sql.raw(`'${TIME_ZONE}'`)}, 'YYYY-MM-DD')`;
  const unitPrice = sql`${auctionSales.price}::float8 / ${auctionSales.amount}`;
  const rows = await db
    .select({
      day,
      quality: auctionSales.quality,
      isAll: sql<number>`grouping(${auctionSales.quality})`,
      median: sql<number>`percentile_cont(0.5) within group (order by ${unitPrice})`,
      min: sql<number>`min(${unitPrice})`,
      sales: sql<number>`count(*)::int`,
      amount: sql<number>`sum(${auctionSales.amount})::int`,
    })
    .from(auctionSales)
    .where(
      and(eq(auctionSales.itemId, itemId), gte(auctionSales.soldAt, since)),
    )
    .groupBy(sql`grouping sets ((${day}), (${day}, ${auctionSales.quality}))`)
    .orderBy(day);
  return rows.flatMap(({ isAll, quality, ...row }): AuctionDay[] => {
    if (isAll) return [{ ...row, quality: null }];
    return quality === null ? [] : [{ ...row, quality }];
  });
}

export type { AuctionLot };
