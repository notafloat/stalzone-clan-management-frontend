import { connection } from "next/server";
import { Suspense } from "react";
import { CombatCalculator } from "@/components/items/CombatCalculator";
import { SiteShell } from "@/components/layout/SiteShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyCard } from "@/components/UnavailablePage";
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
    <SiteShell>
      <PageHeader title="Калькулятор боя" />
      <Suspense
        fallback={
          <div className="h-130 animate-pulse rounded-md bg-surface-container-low" />
        }
      >
        <Combat searchParams={searchParams} />
      </Suspense>
    </SiteShell>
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
      <EmptyCard>
        Список предметов сейчас недоступен. Попробуйте через минуту.
      </EmptyCard>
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
