import { connection } from "next/server";
import { Suspense } from "react";
import { AuctionSearch } from "@/components/auction/AuctionSearch";
import { ItemCards } from "@/components/items/ItemCards";
import { ItemFilters } from "@/components/items/ItemFilters";
import { ItemGroups } from "@/components/items/ItemGroups";
import { SiteShell } from "@/components/layout/SiteShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyCard } from "@/components/UnavailablePage";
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
    <SiteShell>
      <PageHeader title="Предметы игры" />
      <Suspense
        fallback={
          <div className="h-130 animate-pulse rounded-md bg-surface-container-low" />
        }
      >
        <Items searchParams={searchParams} />
      </Suspense>
    </SiteShell>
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
      <EmptyCard>
        Список предметов сейчас недоступен. Попробуйте через минуту.
      </EmptyCard>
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
      <section className="flex flex-col gap-3">
        <h2 className="text-title-medium">
          {browse.class ?? group?.label}{" "}
          <span className="font-mono text-on-surface-variant">
            {items.length}
          </span>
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
