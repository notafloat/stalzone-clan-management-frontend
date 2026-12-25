import { connection } from "next/server";
import { Suspense } from "react";
import { SiteShell } from "@/components/layout/SiteShell";
import { SquadsView } from "@/components/squads/SquadsView";
import { UnavailablePage } from "@/components/UnavailablePage";
import { getDb } from "@/lib/db/client";
import { getClanGear } from "@/lib/gear/store";
import {
  getCurrentMembership,
  getPermissions,
  getRoster,
} from "@/lib/members/roster";
import { getTemplateSettings } from "@/lib/settings/store";
import { getLineup } from "@/lib/squads/store";

const SQUADS_PATH = "/squads";

export default function SquadsPage() {
  return (
    <SiteShell width="max-w-390">
      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-md bg-surface-container-low" />
        }
      >
        <Squads />
      </Suspense>
    </SiteShell>
  );
}

async function Squads() {
  await connection();
  const [membership, members] = await Promise.all([
    getCurrentMembership(SQUADS_PATH),
    getRoster(SQUADS_PATH, { lastLogins: false }),
  ]);

  const unavailable = (message: string) => (
    <UnavailablePage title="Отряды" message={message} />
  );

  const db = getDb();
  if (!db) return unavailable("Отряды ещё не подключены к базе данных.");

  const saved = await getLineup(db).catch((error) => {
    console.error("Could not load the lineup:", error);
    return null;
  });
  if (!saved) return unavailable("Отряды временно недоступны.");
  const permissions = await getPermissions(membership);
  const canEdit = permissions.has("squads");
  const [{ templates }, gear] = await Promise.all([
    getTemplateSettings(),
    canEdit
      ? getClanGear(db).catch((error) => {
          console.error("Could not load the clan's gear:", error);
          return null;
        })
      : null,
  ]);
  const gearByName = new Map(gear?.map((row) => [row.name, row]));

  return (
    <SquadsView
      initialLineup={saved.lineup}
      initialVersion={saved.version}
      members={members.map(({ name, rank, tags }) => ({
        name,
        rank,
        tags,
        gear: gearByName.get(name) ?? null,
      }))}
      me={membership.clan.member.name}
      canEdit={canEdit}
      canEditTags={permissions.has("tags")}
      templates={templates}
    />
  );
}
