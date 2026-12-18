import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuctionSearch } from "@/components/auction/AuctionSearch";
import { GearIcon } from "@/components/gear/GearIcon";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { auctionCategoryLabel, type AuctionItem } from "@/lib/auction/auction";
import { getAuctionCatalog } from "@/lib/auction/catalog";
import {
  getBusiestItems,
  getFavorites,
  getRecentItems,
} from "@/lib/auction/store";
import { getDb } from "@/lib/db/client";
import { getCurrentMembership } from "@/lib/members/roster";

/** More than two rows hold on the widest screen. */
const RECENT_ITEMS = 12;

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
  const { session } = await getCurrentMembership("/auction");
  const db = getDb();
  const [catalog, recent, busiest, favorites] = await Promise.all([
    getAuctionCatalog(),
    db && session.characterId
      ? getRecentItems(db, session.characterId, RECENT_ITEMS).catch(() => [])
      : [],
    db ? getBusiestItems(db).catch(() => []) : [],
    db && session.characterId
      ? getFavorites(db, session.characterId).catch(() => [])
      : [],
  ]);
  const byId = new Map(catalog.map((item) => [item.id, item]));
  const withCategory = (item: AuctionItem) => ({
    item,
    note: auctionCategoryLabel(item.category),
  });
  const favoriteItems = favorites.flatMap(({ itemId }) => {
    const item = byId.get(itemId);
    return item ? [withCategory(item)] : [];
  });
  const recentItems = recent.flatMap(({ itemId }) => byId.get(itemId) ?? []);
  const busiestItems = busiest.flatMap(({ itemId, salesPerDay }) => {
    const item = byId.get(itemId);
    return item
      ? [{ item, note: `≈ ${formatSalesPerDay(salesPerDay)} продаж в день` }]
      : [];
  });

  return (
    <>
      <AuctionSearch />
      <ItemList title="Избранное" items={favoriteItems} />
      <ItemList
        title="Вы недавно смотрели"
        twoRows
        items={recentItems.map(withCategory)}
      />
      <ItemList
        title="Отслеживаются постоянно: больше всего оборот"
        items={busiestItems}
      />
    </>
  );
}

const formatSalesPerDay = (value: number) =>
  value.toLocaleString("ru-RU", {
    maximumFractionDigits: value < 10 ? 1 : 0,
  });

function ItemList({
  title,
  items,
  twoRows = false,
}: {
  title: string;
  items: { item: AuctionItem; note: string }[];
  /** As many as fit in two rows, however wide the screen. */
  twoRows?: boolean;
}) {
  if (items.length === 0) return null;
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="text-[11.5px] font-semibold tracking-[0.12em] text-ink-strong uppercase">
        {title}
      </h2>
      <ul
        className={`grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-2 ${
          // Rows of a fixed height, and only two of them showing.
          twoRows ? "max-h-[128px] auto-rows-[60px] overflow-hidden" : ""
        }`}
      >
        {items.map(({ item, note }) => (
          <li key={item.id}>
            <Link
              href={`/auction/${item.id}`}
              className="flex h-full items-center gap-3 rounded-md border border-solid border-line bg-surface px-3 py-2 text-ink no-underline hover:border-edge-207"
            >
              <GearIcon item={item} size={36} />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-[14px] font-medium">
                  {item.name}
                </span>
                <span className="truncate text-[12px] text-muted">{note}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
