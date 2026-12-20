import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuctionSearch } from "@/components/auction/AuctionSearch";
import { ItemCards } from "@/components/items/ItemCards";
import { ItemFilters } from "@/components/items/ItemFilters";
import { ItemGroups } from "@/components/items/ItemGroups";
import { SiteShell } from "@/components/layout/SiteShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { button } from "@/components/ui/styles";
import { EmptyCard } from "@/components/UnavailablePage";
import { auctionCategoryLabel, type AuctionItem } from "@/lib/auction/auction";
import {
  AUCTION_SORTS,
  browseHref,
  browseItems,
  parseBrowse,
  salesNote,
  type BrowseSearchParams,
  type ItemActivity,
} from "@/lib/auction/browse";
import { getAuctionCatalog } from "@/lib/auction/catalog";
import { getActivity, getFavorites, getRecentItems } from "@/lib/auction/store";
import { getDb } from "@/lib/db/client";
import { getCurrentMembership } from "@/lib/members/roster";

/** More than two rows hold on the widest screen. */
const RECENT_ITEMS = 12;
/** How many of the catalogue show at first, and how many more each time. */
const PAGE_ITEMS = 60;

export default function AuctionPage({
  searchParams,
}: {
  searchParams: BrowseSearchParams;
}) {
  return (
    <SiteShell>
      <PageHeader title="Цены и продажи" />
      <Suspense
        fallback={
          <div className="h-60 animate-pulse rounded-md bg-surface-container-low" />
        }
      >
        <Auction searchParams={searchParams} />
      </Suspense>
    </SiteShell>
  );
}

async function Auction({ searchParams }: { searchParams: BrowseSearchParams }) {
  await connection();
  const { session } = await getCurrentMembership("/auction");
  const db = getDb();
  const [catalog, params, recent, activity, favorites] = await Promise.all([
    getAuctionCatalog(),
    searchParams,
    db && session.characterId
      ? getRecentItems(db, session.characterId, RECENT_ITEMS).catch(() => [])
      : [],
    db
      ? getActivity(db).catch(() => new Map<string, ItemActivity>())
      : new Map<string, ItemActivity>(),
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

  const wanted = parseBrowse(params, AUCTION_SORTS);
  const { group, classes, ranks, items, browse } = browseItems(
    catalog,
    wanted,
    wanted.sort ?? AUCTION_SORTS[0],
    activity,
  );
  const shown = items.slice(0, browse.show ?? PAGE_ITEMS);
  // Right after the first start, or the update that began keeping prices.
  const unpriced = catalog.filter(({ id }) => {
    const sold = activity.get(id);
    return !sold || (sold.salesPerDay > 0 && sold.unitPrice === null);
  }).length;

  return (
    <>
      <AuctionSearch />
      <ItemList title="Избранное" items={favoriteItems} />
      <ItemList
        title="Вы недавно смотрели"
        twoRows
        items={recentItems.map(withCategory)}
      />
      {catalog.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-title-medium">
            {browse.class ?? group?.label ?? "Все предметы"}{" "}
            <span className="font-mono text-on-surface-variant">
              {items.length}
            </span>
          </h2>
          <ItemGroups
            basePath="/auction"
            browse={browse}
            classes={classes}
            hasAll
          />
          <ItemFilters
            basePath="/auction"
            browse={browse}
            sorts={AUCTION_SORTS}
            ranks={ranks}
            hasPrices
          />
          <p className="text-body-small text-on-surface-variant">
            Цена — медиана за штуку по продажам за месяц, обновляется раз в
            неделю. У артефактов в ней все редкости вместе.
            {unpriced > 0 &&
              ` Пока без цены: ${unpriced}, она появится, когда сайт измерит эти предметы.`}
          </p>
          {items.length === 0 ? (
            <EmptyCard>Под эти фильтры ничего не подходит.</EmptyCard>
          ) : (
            <ItemCards
              items={shown.map((item) => ({
                item,
                note: salesNote(activity.get(item.id)),
              }))}
              basePath="/auction"
            />
          )}
          {shown.length < items.length && (
            <Link
              href={browseHref("/auction", browse, {
                show: shown.length + PAGE_ITEMS,
              })}
              replace
              scroll={false}
              prefetch={false}
              className={`${button("outlined")} self-center`}
            >
              Показать ещё
            </Link>
          )}
        </section>
      )}
    </>
  );
}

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
    <section className="flex flex-col gap-3">
      <h2 className="text-title-medium">{title}</h2>
      <ItemCards items={items} basePath="/auction" twoRows={twoRows} />
    </section>
  );
}
