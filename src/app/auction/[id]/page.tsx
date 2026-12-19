import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuctionItemView } from "@/components/auction/AuctionItemView";
import { FavoriteButton } from "@/components/auction/FavoriteButton";
import { CompareButton } from "@/components/items/CompareButton";
import { ItemCard } from "@/components/items/ItemCard";
import { ItemCards } from "@/components/items/ItemCards";
import { HEADER_LINK, ItemHeader } from "@/components/items/ItemHeader";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { UnavailablePage } from "@/components/UnavailablePage";
import { isArtefact, PERIODS, type AuctionItem } from "@/lib/auction/auction";
import { salesNote, type ItemActivity } from "@/lib/auction/browse";
import { findAuctionItem, getAuctionCatalog } from "@/lib/auction/catalog";
import {
  getActivity,
  getAuctionDays,
  getAuctionState,
  isFavorite as isItemFavorite,
} from "@/lib/auction/store";
import { getDb, type Db } from "@/lib/db/client";
import {
  hasComparison,
  isComparable,
  sortBySimilarity,
} from "@/lib/gear/compare";
import { getCurrentMembership } from "@/lib/members/roster";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Moscow has had no summer time since 2014. */
const MOSCOW_OFFSET = "+03:00";

const SIMILAR_ITEMS = 8;

/** "2026-12-19" in Moscow. */
const moscowDay = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Moscow" }).format(date);

const addDays = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);

type Params = Promise<{ id: string }>;

export default function AuctionItemPage({ params }: { params: Params }) {
  return (
    <div className="font-golos">
      <SiteHeader />
      <main className="mx-auto flex max-w-330 flex-col gap-5 px-[clamp(14px,3vw,32px)] pt-7 pb-28">
        <Suspense
          fallback={
            <div className="h-130 animate-pulse rounded-md border border-solid border-line bg-surface" />
          }
        >
          <AuctionItemContent params={params} />
        </Suspense>
      </main>
    </div>
  );
}

async function AuctionItemContent({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const { session } = await getCurrentMembership(
    `/auction/${encodeURIComponent(id)}`,
  );
  const item = await findAuctionItem(id);
  if (!item) notFound();

  const db = getDb();
  if (!db) {
    return (
      <UnavailablePage
        eyebrow="Аукцион"
        title={item.name}
        message="Аукцион ещё не подключён к базе данных."
      />
    );
  }

  const now = new Date();
  const today = moscowDay(now);
  const firstDay = addDays(today, 1 - Math.max(...PERIODS));
  const [state, days, isFavorite] = await Promise.all([
    getAuctionState(db, id),
    getAuctionDays(db, id, new Date(`${firstDay}T00:00:00${MOSCOW_OFFSET}`)),
    session.characterId ? isItemFavorite(db, session.characterId, id) : false,
  ]);
  const filledTo = state?.filledTo ?? null;

  return (
    <>
      <ItemHeader item={item} section={{ href: "/auction", label: "Аукцион" }}>
        <Link href={`/items/${item.id}`} className={HEADER_LINK}>
          О предмете
        </Link>
        {hasComparison(item) && <CompareButton item={item} />}
        {session.characterId && (
          <FavoriteButton itemId={item.id} isFavorite={isFavorite} />
        )}
      </ItemHeader>
      <AuctionItemView
        itemId={item.id}
        isArtefact={isArtefact(item)}
        today={today}
        days={days}
        // The day the stored history reaches into is only partly there, unless it all is.
        coveredFrom={
          filledTo &&
          (state?.isComplete
            ? moscowDay(filledTo)
            : addDays(moscowDay(filledTo), 1))
        }
        isComplete={state?.isComplete ?? false}
        hasSynced={Boolean(state?.syncedAt)}
        lots={state?.lots ?? []}
        lotCount={state?.lotCount ?? 0}
        lotsAt={state?.lotsAt?.toISOString() ?? null}
        renderedAt={now.toISOString()}
        characteristics={<ItemCard item={item} />}
      />
      {hasComparison(item) && (
        <Suspense>
          <SimilarItems db={db} item={item} />
        </Suspense>
      )}
    </>
  );
}

/** The same class and the nearest rank first, as in the comparison. */
async function SimilarItems({ db, item }: { db: Db; item: AuctionItem }) {
  const catalog = await getAuctionCatalog();
  const similar = sortBySimilarity(
    item,
    catalog.filter(
      (other) => other.id !== item.id && isComparable(item, other),
    ),
  ).slice(0, SIMILAR_ITEMS);
  if (similar.length === 0) return null;
  const activity = await getActivity(
    db,
    similar.map(({ id }) => id),
  ).catch(() => new Map<string, ItemActivity>());

  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="text-[11.5px] font-semibold tracking-[0.12em] text-ink-strong uppercase">
        Похожие предметы
      </h2>
      <ItemCards
        items={similar.map((other) => ({
          item: other,
          note: salesNote(activity.get(other.id)),
        }))}
        basePath="/auction"
        canCompare
      />
    </section>
  );
}
