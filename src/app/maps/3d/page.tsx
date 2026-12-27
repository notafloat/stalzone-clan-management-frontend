import { connection } from "next/server";
import { Suspense } from "react";
import { SiteShell } from "@/components/layout/SiteShell";
import { Map3DPage } from "@/components/map3d/Map3DPage";
import { UnavailablePage } from "@/components/UnavailablePage";
import { getDb } from "@/lib/db/client";
import { logFailure } from "@/lib/log-failure";
import { getMapManifest } from "@/lib/map3d/files";
import { getSaves } from "@/lib/map3d/saves-store";
import { getCurrentMembership, getPermissions } from "@/lib/members/roster";
import { getLineup } from "@/lib/squads/store";

const PATH = "/maps/3d";

export default function Page() {
  return (
    <SiteShell width="max-w-none" isWorkspace>
      <Suspense
        fallback={
          <div className="min-h-96 flex-1 animate-pulse rounded-md bg-surface-container-low" />
        }
      >
        <Map3D />
      </Suspense>
    </SiteShell>
  );
}

async function Map3D() {
  await connection();
  const membership = await getCurrentMembership(PATH);
  const manifest = await getMapManifest();
  if (!manifest) {
    return (
      <UnavailablePage
        title="3D-карта"
        message="Файлов карты на этом сервере пока нет."
      />
    );
  }
  const db = getDb();
  // Without the squads there is still the whole clan to be on the map with.
  const [saved, saves, permissions] = await Promise.all([
    db && getLineup(db).catch(logFailure("read the squads")),
    db && getSaves(db).catch(logFailure("read the plans of the 3D map")),
    getPermissions(membership),
  ]);
  return (
    <Map3DPage
      manifest={manifest}
      squads={(saved?.lineup.squads ?? []).map(({ id, name }) => ({
        id,
        name,
      }))}
      me={membership.clan.member.name}
      saves={saves}
      canEdit={permissions.has("maps")}
    />
  );
}
