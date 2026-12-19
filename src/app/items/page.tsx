import { connection } from "next/server";
import { Suspense } from "react";
import { AuctionSearch } from "@/components/auction/AuctionSearch";
import { ItemCards } from "@/components/items/ItemCards";
import { ItemFilters } from "@/components/items/ItemFilters";
import { ItemGroups } from "@/components/items/ItemGroups";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { getAuctionCatalog } from "@/lib/auction/catalog";
import {
  browseItems,
  DIRECTORY_SORTS,
  parseBrowse,
  type BrowseSearchParams,
} from "@/lib/auction/browse";
import { classLabel, ITEM_GROUPS } from "@/lib/auction/groups";
import { rankLabel } from "@/lib/gear/gear";
import { getCurrentMembership } from "@/lib/members/roster";

export default function ItemsPage({
  searchParams,
}: {
  searchParams: BrowseSearchParams;
}) {
  return (
    <div className="font-golos">
      <SiteHeader />
      <main className="mx-auto flex max-w-330 flex-col gap-5 px-[clamp(14px,3vw,32px)] pt-7 pb-28">
        <div className="border-b border-solid border-line pb-4">
          <div className="text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">
            Справочник
          </div>
          <h1 className="mt-1.5 text-[clamp(22px,3vw,28px)] leading-[1.15] font-semibold tracking-[-0.01em]">
            Предметы игры
          </h1>
        </div>
        <Suspense
          fallback={
            <div className="h-130 animate-pulse rounded-md border border-solid border-line bg-surface" />
          }
        >
          <Items searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function Items({ searchParams }: { searchParams: BrowseSearchParams }) {
  await connection();
  await getCurrentMembership("/items");
  const [catalog, params] = await Promise.all([
    getAuctionCatalog(),
    searchParams,
  ]);
  if (catalog.length === 0) {
    return (
      <div className="rounded-md border border-solid border-line bg-surface p-10 text-center text-sm text-muted">
        Список предметов сейчас недоступен. Попробуйте через минуту.
      </div>
    );
  }

  const wanted = parseBrowse(params, DIRECTORY_SORTS);
  const { group, classes, ranks, items, browse } = browseItems(
    catalog,
    { ...wanted, group: wanted.group ?? ITEM_GROUPS[0].id },
    wanted.sort ?? DIRECTORY_SORTS[0],
  );

  return (
    <>
      <AuctionSearch basePath="/items" />
      <ItemGroups basePath="/items" browse={browse} classes={classes} />
      <ItemFilters
        basePath="/items"
        browse={browse}
        sorts={DIRECTORY_SORTS}
        ranks={ranks}
      />
      <section className="flex flex-col gap-2.5">
        <h2 className="text-[11.5px] font-semibold tracking-[0.12em] text-ink-strong uppercase">
          {browse.class ?? group?.label}{" "}
          <span className="font-jetbrains-mono text-muted">{items.length}</span>
        </h2>
        <ItemCards
          items={items.map((item) => ({
            item,
            note: [
              classLabel(item.category),
              // Artefacts have grades instead, and "Отмычка" also means no rank at all.
              item.rank !== "DEFAULT" && rankLabel(item.rank),
            ]
              .filter(Boolean)
              .join(" · "),
          }))}
          basePath="/items"
        />
      </section>
    </>
  );
}
