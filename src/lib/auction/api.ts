import "server-only";
import { REGION } from "@/lib/members/members";
import { fetchStalzonePublic } from "@/lib/stalzone/client";
import type { LotListing, PricesListing } from "@/lib/stalzone/types";
import type { AuctionLot } from "./auction";

/** The most the API returns at once. */
export const PAGE_SIZE = 200;
const REQUEST_TIMEOUT_MS = 30_000;

/**
 * Cloudflare caches these for hours by the path alone, so that every query gets the same few
 * sales. With a slash at the end it doesn't, and the query works.
 */
const auctionPath = (itemId: string, list: "history" | "lots") =>
  `/${REGION}/auction/${encodeURIComponent(itemId)}/${list}/`;

export type Sale = {
  soldAt: Date;
  price: number;
  amount: number;
  quality: number | null;
  level: number | null;
};

const whole = (value: unknown) =>
  typeof value === "number" && Number.isInteger(value) ? value : null;

/** Newest first. `offset` counts from the newest sale. */
export async function fetchSales(itemId: string, offset: number) {
  const listing = await fetchStalzonePublic<PricesListing>(
    `${auctionPath(itemId, "history")}?limit=${PAGE_SIZE}&offset=${offset}&additional=true`,
    0,
    AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  );
  const sales: Sale[] = listing.prices.flatMap(
    ({ amount, price, time, additional }) => {
      const soldAt = new Date(time);
      if (Number.isNaN(soldAt.getTime()) || !(amount > 0)) return [];
      return [
        {
          soldAt,
          price,
          amount,
          quality: whole(additional?.qlt),
          level: whole(additional?.ptn),
        },
      ];
    },
  );
  return { total: listing.total, sales };
}

/** The cheapest to buy out first, then those that can't be. */
export async function fetchLots(itemId: string, offset = 0) {
  const listing = await fetchStalzonePublic<LotListing>(
    `${auctionPath(itemId, "lots")}?limit=${PAGE_SIZE}&offset=${offset}&sort=buyout_price&order=asc&additional=true`,
    0,
    AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  );
  const lots: AuctionLot[] = listing.lots.map((lot) => ({
    amount: lot.amount,
    // There is no current price until someone bids, and no start price if nobody can.
    bid: lot.currentPrice || lot.startPrice || null,
    buyoutPrice: lot.buyoutPrice > 0 ? lot.buyoutPrice : null,
    endTime: lot.endTime,
    quality: whole(lot.additional?.qlt),
    level: whole(lot.additional?.ptn),
  }));
  return { total: listing.total, lots };
}
