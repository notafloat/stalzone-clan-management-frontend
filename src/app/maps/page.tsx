import { connection } from "next/server";
import { Suspense } from "react";
import { SiteShell } from "@/components/layout/SiteShell";
import { MapsView } from "@/components/maps/MapsView";
import { UnavailablePage } from "@/components/UnavailablePage";
import { getDb } from "@/lib/db/client";
import { getMaps, getPlans } from "@/lib/maps/store";
import { getCurrentMembership, getPermissions } from "@/lib/members/roster";
import { getLineup } from "@/lib/squads/store";

const MAPS_PATH = "/maps";

type MapsSearchParams = Promise<{ plan?: string }>;

export default function MapsPage({
  searchParams,
}: {
  searchParams: MapsSearchParams;
}) {
  return (
    <SiteShell width="max-w-none" isWorkspace>
      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-md bg-surface-container-low" />
        }
      >
        <Maps searchParams={searchParams} />
      </Suspense>
    </SiteShell>
  );
}

async function Maps({ searchParams }: { searchParams: MapsSearchParams }) {
  await connection();
  const membership = await getCurrentMembership(MAPS_PATH);
  const permissions = await getPermissions(membership);
  const unavailable = (message: string) => (
    <UnavailablePage title="Планы на картах" message={message} />
  );

  const db = getDb();
  if (!db) return unavailable("Карты ещё не подключены к базе данных.");

  const loaded = await Promise.all([
    getMaps(db).then(async (maps) => ({
      maps,
      plans: await getPlans(db, maps),
    })),
    getLineup(db),
    searchParams,
  ]).catch((error) => {
    console.error("Could not load the map plans:", error);
    return null;
  });
  if (!loaded) return unavailable("Карты временно недоступны.");
  const [{ maps, plans }, { lineup }, { plan }] = loaded;

  return (
    <MapsView
      initialMaps={maps}
      initialPlans={plans}
      initialPlanId={plan}
      squads={lineup.squads}
      me={membership.clan.member.name}
      canEdit={permissions.has("maps")}
    />
  );
}
