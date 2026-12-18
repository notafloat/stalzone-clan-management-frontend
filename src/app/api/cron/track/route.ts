import { createHash, timingSafeEqual } from "node:crypto";
import { after, NextResponse, type NextRequest } from "next/server";
import { getAuctionCatalog } from "@/lib/auction/catalog";
import { trackAuction } from "@/lib/auction/store";
import { getDb, type Db } from "@/lib/db/client";
import { CRON_SECRET } from "@/lib/env";
import { runTracker } from "@/lib/tracker/tracker";

const MINUTE_MS = 60 * 1000;
/** Requests take seconds, so the auction is tracked after the answer, for at most this long. */
const AUCTION_BUDGET_MS = 4 * MINUTE_MS;
/** Items nobody opened for that long are left alone, unless they are among the busiest. */
const AUCTION_VIEWED_WITHIN_MS = 7 * 24 * 60 * MINUTE_MS;
const AUCTION_STALE_AFTER_MS = 30 * MINUTE_MS;

let isTrackingAuction = false;

function trackAuctionAfter(db: Db) {
  if (isTrackingAuction) return;
  isTrackingAuction = true;
  after(async () => {
    try {
      const { measured, items, requests } = await trackAuction(db, {
        // Without the list, items are tracked but none are measured.
        catalog: await getAuctionCatalog().catch(() => []),
        budgetMs: AUCTION_BUDGET_MS,
        viewedWithinMs: AUCTION_VIEWED_WITHIN_MS,
        staleAfterMs: AUCTION_STALE_AFTER_MS,
      });
      if (requests > 0) {
        console.log(
          `Auction: ${requests} requests, ${measured} items measured, ${items} tracked`,
        );
      }
    } catch (error) {
      console.error("Could not track the auction:", error);
    } finally {
      isTrackingAuction = false;
    }
  });
}

const sha256 = (value: string) => createHash("sha256").update(value).digest();

function isAuthorized(req: NextRequest, secret: string) {
  const header = req.headers.get("authorization") ?? "";
  return timingSafeEqual(sha256(header), sha256(`Bearer ${secret}`));
}

export async function POST(req: NextRequest) {
  const db = getDb();
  if (!CRON_SECRET || !db) {
    return NextResponse.json(
      { error: "CRON_SECRET and DATABASE_URL must be set" },
      { status: 503 },
    );
  }
  if (!isAuthorized(req, CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await runTracker(db);
  trackAuctionAfter(db);
  return NextResponse.json(result);
}
