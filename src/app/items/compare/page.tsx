import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ItemComparison } from "@/components/items/ItemComparison";
import { SiteHeader } from "@/components/layout/SiteHeader";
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
    <div className="font-golos">
      <SiteHeader />
      <main className="mx-auto flex max-w-330 flex-col gap-5 px-[clamp(14px,3vw,32px)] pt-7 pb-28">
        <div className="border-b border-solid border-line pb-4">
          <div className="text-[11px] font-semibold tracking-[0.14em] uppercase">
            <Link href="/items" className="text-muted no-underline">
              Справочник
            </Link>
          </div>
          <h1 className="mt-1.5 text-[clamp(22px,3vw,28px)] leading-[1.15] font-semibold tracking-[-0.01em]">
            Сравнение предметов
          </h1>
        </div>
        <Suspense
          fallback={
            <div className="h-130 animate-pulse rounded-md border border-solid border-line bg-surface" />
          }
        >
          <Comparison searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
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
      <div className="rounded-md border border-solid border-line bg-surface p-10 text-center text-sm text-muted">
        Откройте предмет в{" "}
        <Link href="/items" className="text-ink">
          справочнике
        </Link>{" "}
        и нажмите «Сравнить с похожими».
      </div>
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
