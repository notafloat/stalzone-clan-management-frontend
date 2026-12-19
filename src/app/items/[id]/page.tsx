import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { HEADER_LINK, ItemHeader } from "@/components/items/ItemHeader";
import { ItemCard } from "@/components/items/ItemCard";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { findAuctionItem } from "@/lib/auction/catalog";
import { combatHref } from "@/lib/gear/combat";
import { compareHref, hasComparison } from "@/lib/gear/compare";
import { getCurrentMembership } from "@/lib/members/roster";

type Params = Promise<{ id: string }>;

export default function ItemPage({ params }: { params: Params }) {
  return (
    <div className="font-golos">
      <SiteHeader />
      <main className="mx-auto flex max-w-330 flex-col gap-5 px-[clamp(14px,3vw,32px)] pt-7 pb-28">
        <Suspense
          fallback={
            <div className="h-100 animate-pulse rounded-md border border-solid border-line bg-surface" />
          }
        >
          <Item params={params} />
        </Suspense>
      </main>
    </div>
  );
}

async function Item({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  await getCurrentMembership(`/items/${encodeURIComponent(id)}`);
  const item = await findAuctionItem(id);
  if (!item) notFound();
  const combat = combatHref(item);

  return (
    <>
      <ItemHeader item={item} section={{ href: "/items", label: "Справочник" }}>
        {hasComparison(item) && (
          <Link
            href={compareHref([item.id])}
            prefetch={false}
            className={HEADER_LINK}
          >
            Сравнить с похожими
          </Link>
        )}
        {combat && (
          <Link href={combat} prefetch={false} className={HEADER_LINK}>
            Рассчитать бой
          </Link>
        )}
        {/* Opening it there makes the site collect its sales, so not before it's asked for. */}
        <Link
          href={`/auction/${item.id}`}
          prefetch={false}
          className={HEADER_LINK}
        >
          Цены на аукционе
        </Link>
      </ItemHeader>
      <ItemCard item={item} showDescription />
    </>
  );
}
