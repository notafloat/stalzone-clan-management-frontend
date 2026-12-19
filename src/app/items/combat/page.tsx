import { connection } from "next/server";
import { Suspense } from "react";
import { CombatCalculator } from "@/components/items/CombatCalculator";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { isArtefact } from "@/lib/auction/auction";
import { getAuctionCatalog } from "@/lib/auction/catalog";
import { getDb } from "@/lib/db/client";
import { isPlate, isShooting, isWearable } from "@/lib/gear/combat";
import { getCharacterGear } from "@/lib/gear/store";
import { getCurrentMembership } from "@/lib/members/roster";

type CombatSearchParams = Promise<{
  weapon?: string | string[];
  armor?: string | string[];
}>;

export default function CombatPage({
  searchParams,
}: {
  searchParams: CombatSearchParams;
}) {
  return (
    <div className="font-golos">
      <SiteHeader />
      <main className="mx-auto flex max-w-330 flex-col gap-5 px-[clamp(14px,3vw,32px)] pt-7 pb-28">
        <div className="border-b border-solid border-line pb-4">
          <div className="text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">
            Прочее
          </div>
          <h1 className="mt-1.5 text-[clamp(22px,3vw,28px)] leading-[1.15] font-semibold tracking-[-0.01em]">
            Калькулятор боя
          </h1>
        </div>
        <Suspense
          fallback={
            <div className="h-130 animate-pulse rounded-md border border-solid border-line bg-surface" />
          }
        >
          <Combat searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function Combat({ searchParams }: { searchParams: CombatSearchParams }) {
  await connection();
  const { weapon, armor } = await searchParams;
  const start = new URLSearchParams();
  if (typeof weapon === "string") start.set("weapon", weapon);
  if (typeof armor === "string") start.set("armor", armor);
  // Back to the same items after signing in.
  const { session } = await getCurrentMembership(
    start.size > 0 ? `/items/combat?${start}` : "/items/combat",
  );

  const db = getDb();
  const [catalog, gear] = await Promise.all([
    getAuctionCatalog(),
    db && session.characterId
      ? getCharacterGear(db, session.characterId).catch((error) => {
          console.error("Failed to read the player's own gear", error);
          return [];
        })
      : [],
  ]);
  if (catalog.length === 0) {
    return (
      <div className="rounded-md border border-solid border-line bg-surface p-10 text-center text-sm text-muted">
        Список предметов сейчас недоступен. Попробуйте через минуту.
      </div>
    );
  }

  const weapons = catalog.filter(isShooting);
  const armors = catalog.filter(isWearable);
  return (
    <CombatCalculator
      // Links to it from items start it again.
      key={start.toString()}
      weapons={weapons}
      armors={armors}
      bullets={catalog.filter(({ category }) => category === "bullet")}
      plates={catalog.filter(isPlate)}
      supplies={catalog.filter(({ category }) => category.startsWith("supply"))}
      containers={catalog.filter(({ category }) =>
        /^(containers|backpacks)/.test(category),
      )}
      artefacts={catalog.filter(isArtefact)}
      own={gear.map(
        ({ id, kind, category, name, rank, level, totals, artefacts }) => ({
          id,
          kind,
          category,
          name,
          rank,
          level,
          totals,
          artefacts,
        }),
      )}
      startWeapon={weapons.find(({ id }) => id === weapon) ?? null}
      startArmor={armors.find(({ id }) => id === armor) ?? null}
    />
  );
}
