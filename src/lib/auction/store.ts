import "server-only";
import { and, count, desc, eq, gte, isNull, lt, or, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { auctionItems, auctionSales } from "@/lib/db/schema";
import type { AuctionDay, AuctionLot } from "./auction";
import { fetchLots, fetchSales, PAGE_SIZE, type Sale } from "./api";

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
/** How far back the tracker fills in an item's history. Newer sales are kept from then on. */
const HISTORY_DAYS = 90;
/** Older sales are deleted. */
const KEEP_DAYS = 365;
const TIME_ZONE = "Europe/Moscow";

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

async function syncLots(db: Db, itemId: string) {
  const { total, lots } = await fetchLots(itemId);
  await db
    .update(auctionItems)
    .set({ lots, lotCount: total, lotsAt: new Date() })
    .where(eq(auctionItems.itemId, itemId));
}

/** What a member who just opened the item should see. */
export async function syncOpenedItem(
  db: Db,
  itemId: string,
  { minIntervalMs, maxPages }: { minIntervalMs: number; maxPages: number },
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
    await Promise.all([syncNewest(db, state, maxPages), syncLots(db, itemId)]);
    return true;
  });
}

/**
 * For items opened recently: keeps their newest sales current and fills in their history,
 * until a request would no longer fit in the time.
 */
export async function trackAuction(
  db: Db,
  {
    budgetMs,
    viewedWithinMs,
    staleAfterMs,
  }: { budgetMs: number; viewedWithinMs: number; staleAfterMs: number },
) {
  const started = Date.now();
  // A request takes up to about ten seconds.
  const hasTime = () => Date.now() - started < budgetMs - 10_000;
  const now = new Date();
  const states = await db
    .select()
    .from(auctionItems)
    .where(
      and(
        gte(auctionItems.viewedAt, new Date(now.getTime() - viewedWithinMs)),
        or(
          eq(auctionItems.isComplete, false),
          isNull(auctionItems.syncedAt),
          lt(auctionItems.syncedAt, new Date(now.getTime() - staleAfterMs)),
        ),
      ),
    )
    .orderBy(desc(auctionItems.viewedAt));

  let requests = 0;
  for (const { itemId } of states) {
    if (!hasTime()) break;
    await exclusively(itemId, async () => {
      let state = await getState(db, itemId);
      const isStale =
        !state?.syncedAt ||
        Date.now() - state.syncedAt.getTime() > staleAfterMs;
      if (state && isStale) {
        await syncNewest(db, state, 1);
        requests++;
        state = await getState(db, itemId);
      }
      while (state && hasTime() && (await fillOlder(db, state))) {
        requests++;
        state = await getState(db, itemId);
      }
    });
  }
  await pruneSales(db);
  return { items: states.length, requests };
}

let lastPrune = 0;

async function pruneSales(db: Db) {
  if (Date.now() - lastPrune < DAY_MS) return;
  lastPrune = Date.now();
  await db
    .delete(auctionSales)
    .where(lt(auctionSales.soldAt, new Date(Date.now() - KEEP_DAYS * DAY_MS)));
}

export const getAuctionState = getState;

/** The items opened last, for the auction's first page. */
export async function getRecentItems(db: Db, limit: number) {
  return db
    .select({ itemId: auctionItems.itemId, viewedAt: auctionItems.viewedAt })
    .from(auctionItems)
    .orderBy(desc(auctionItems.viewedAt))
    .limit(limit);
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
