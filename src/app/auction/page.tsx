import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuctionSearch } from "@/components/auction/AuctionSearch";
import { GearIcon } from "@/components/gear/GearIcon";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { auctionCategoryLabel } from "@/lib/auction/auction";
import { getAuctionCatalog } from "@/lib/auction/catalog";
import { getRecentItems } from "@/lib/auction/store";
import { getDb } from "@/lib/db/client";
import { getCurrentMembership } from "@/lib/members/roster";

const RECENT_ITEMS = 24;

export default function AuctionPage() {
  return (
    <div className="font-golos">
      <SiteHeader />
      <main className="mx-auto flex max-w-330 flex-col gap-5 px-[clamp(14px,3vw,32px)] pt-7 pb-28">
        <div className="border-b border-solid border-line pb-4">
          <div className="text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">
            Аукцион
          </div>
          <h1 className="mt-1.5 text-[clamp(22px,3vw,28px)] leading-[1.15] font-semibold tracking-[-0.01em]">
            Цены и продажи
          </h1>
        </div>
        <Suspense
          fallback={
            <div className="h-60 animate-pulse rounded-md border border-solid border-line bg-surface" />
          }
        >
          <Auction />
        </Suspense>
      </main>
    </div>
  );
}

async function Auction() {
  await connection();
  await getCurrentMembership("/auction");
  const db = getDb();
  const [catalog, recent] = await Promise.all([
    getAuctionCatalog(),
    db ? getRecentItems(db, RECENT_ITEMS).catch(() => []) : [],
  ]);
  const byId = new Map(catalog.map((item) => [item.id, item]));
  const recentItems = recent.flatMap(({ itemId }) => byId.get(itemId) ?? []);

  return (
    <>
      <AuctionSearch />
      {recentItems.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <h2 className="text-[11.5px] font-semibold tracking-[0.12em] text-ink-strong uppercase">
            Недавно смотрели в клане
          </h2>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-2">
            {recentItems.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/auction/${item.id}`}
                  className="flex items-center gap-3 rounded-md border border-solid border-line bg-surface px-3 py-2 text-ink no-underline hover:border-edge-207"
                >
                  <GearIcon item={item} size={36} />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-[14px] font-medium">
                      {item.name}
                    </span>
                    <span className="truncate text-[12px] text-muted">
                      {auctionCategoryLabel(item.category)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
