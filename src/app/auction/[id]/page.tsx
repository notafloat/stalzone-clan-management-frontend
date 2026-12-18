import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuctionCharacteristics } from "@/components/auction/AuctionCharacteristics";
import { AuctionItemView } from "@/components/auction/AuctionItemView";
import { FavoriteButton } from "@/components/auction/FavoriteButton";
import { GearIcon } from "@/components/gear/GearIcon";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { UnavailablePage } from "@/components/UnavailablePage";
import {
  auctionCategoryLabel,
  isArtefact,
  PERIODS,
} from "@/lib/auction/auction";
import { findAuctionItem } from "@/lib/auction/catalog";
import {
  getAuctionDays,
  getAuctionState,
  isFavorite as isItemFavorite,
} from "@/lib/auction/store";
import { canUpgrade, gearKind } from "@/lib/gear/gear";
import { getDb } from "@/lib/db/client";
import { getCurrentMembership } from "@/lib/members/roster";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Moscow has had no summer time since 2014. */
const MOSCOW_OFFSET = "+03:00";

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
          <AuctionItem params={params} />
        </Suspense>
      </main>
    </div>
  );
}

async function AuctionItem({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const { session } = await getCurrentMembership(
    `/auction/${encodeURIComponent(id)}`,
  );
  const item = await findAuctionItem(id);
  if (!item) notFound();

  const kind = gearKind(item.category);
  const characteristics = (
    <AuctionCharacteristics
      item={item}
      canUpgrade={isArtefact(item) || (kind !== null && canUpgrade(kind))}
    />
  );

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
  const header = (
    <div className="flex items-center gap-4 border-b border-solid border-line pb-4">
      <GearIcon item={item} size={56} />
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">
          <Link href="/auction" className="text-muted no-underline">
            Аукцион
          </Link>{" "}
          · {auctionCategoryLabel(item.category)}
        </div>
        <h1 className="mt-1 truncate text-[clamp(22px,3vw,28px)] leading-[1.15] font-semibold tracking-[-0.01em]">
          {item.name}
        </h1>
      </div>
      {session.characterId && (
        <FavoriteButton itemId={item.id} isFavorite={isFavorite} />
      )}
    </div>
  );

  const filledTo = state?.filledTo ?? null;

  return (
    <>
      {header}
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
        characteristics={characteristics}
      />
    </>
  );
}
