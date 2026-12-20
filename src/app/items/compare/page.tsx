import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ItemComparison } from "@/components/items/ItemComparison";
import { SiteShell } from "@/components/layout/SiteShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyCard } from "@/components/UnavailablePage";
import { getAuctionCatalog } from "@/lib/auction/catalog";
import {
  compareHref,
  isComparable,
  MAX_COMPARED,
  sortBySimilarity,
} from "@/lib/gear/compare";
import { getCurrentMembership } from "@/lib/members/roster";

type CompareSearchParams = Promise<{ ids?: string | string[] }>;

export default function ComparePage({
  searchParams,
}: {
  searchParams: CompareSearchParams;
}) {
  return (
    <SiteShell>
      <PageHeader title="Сравнение предметов" />
      <Suspense
        fallback={
          <div className="h-130 animate-pulse rounded-md bg-surface-container-low" />
        }
      >
        <Comparison searchParams={searchParams} />
      </Suspense>
    </SiteShell>
  );
}

async function Comparison({
  searchParams,
}: {
  searchParams: CompareSearchParams;
}) {
  await connection();
  const { ids = [] } = await searchParams;
  const wanted = [...new Set([ids].flat().join(",").split(","))];
  // Back to the same comparison after signing in.
  await getCurrentMembership(compareHref(wanted.map(encodeURIComponent)));
  const catalog = await getAuctionCatalog();
  const found = wanted.flatMap(
    (id) => catalog.find((item) => item.id === id) ?? [],
  );
  const [first] = found;
  if (!first) {
    return (
      <EmptyCard>
        Откройте предмет в{" "}
        <Link href="/items" className="text-primary">
          справочнике
        </Link>{" "}
        и нажмите «Сравнить с похожими».
      </EmptyCard>
    );
  }
  const items = found
    .filter((item) => isComparable(first, item))
    .slice(0, MAX_COMPARED);
  const others = sortBySimilarity(
    first,
    catalog.filter(
      (item) =>
        isComparable(first, item) && !items.some(({ id }) => id === item.id),
    ),
  );

  return <ItemComparison items={items} others={others} />;
}
