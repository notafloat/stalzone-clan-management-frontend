import { connection } from "next/server";
import { Suspense } from "react";
import { KvView } from "@/components/kv/KvView";
import { SiteShell } from "@/components/layout/SiteShell";
import { UnavailablePage } from "@/components/UnavailablePage";
import { dayKey } from "@/lib/dates";
import { getDb } from "@/lib/db/client";
import { getKvData, getKvPlayers, getKvStats } from "@/lib/kv/store";
import { getCurrentMembership, getPermissions } from "@/lib/members/roster";
import { getKvRules } from "@/lib/settings/store";
import { getLineup } from "@/lib/squads/store";

type KvSearchParams = Promise<{ war?: string }>;

export default function KvPage({
  searchParams,
}: {
  searchParams: KvSearchParams;
}) {
  return (
    <SiteShell>
      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-md bg-surface-container-low" />
        }
      >
        <Kv searchParams={searchParams} />
      </Suspense>
    </SiteShell>
  );
}

async function Kv({ searchParams }: { searchParams: KvSearchParams }) {
  await connection();
  const membership = await getCurrentMembership("/kv");
  const permissions = await getPermissions(membership);
  const unavailable = (message: string) => (
    <UnavailablePage title="Активность на КВ" message={message} />
  );

  const db = getDb();
  if (!db) return unavailable("КВ ещё не подключены к базе данных.");

  const loaded = await Promise.all([
    getKvData(db),
    getKvStats(db),
    getKvPlayers(db),
    getKvRules(),
    getLineup(db),
    searchParams,
  ]).catch((error) => {
    console.error("Could not load clan wars:", error);
    return null;
  });
  if (!loaded) return unavailable("КВ временно недоступны.");
  const [{ wars, marks }, stats, players, rules, { lineup }, { war }] = loaded;

  return (
    <KvView
      // Starts over once a war is added or removed, as the view keeps its own copy to edit.
      key={wars.map(({ date }) => date).join()}
      wars={wars}
      marks={marks}
      stats={stats}
      players={players}
      rules={rules}
      planOrder={lineup.squads.map(({ name }) => name)}
      me={membership.clan.member.name}
      canEdit={permissions.has("kv")}
      canEditRules={permissions.has("settings")}
      today={dayKey(new Date())}
      initialWar={war}
    />
  );
}
