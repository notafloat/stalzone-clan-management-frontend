import { connection } from "next/server";
import { Suspense } from "react";
import { KvReport } from "@/components/kv/KvReport";
import { SiteShell } from "@/components/layout/SiteShell";
import { UnavailablePage } from "@/components/UnavailablePage";
import { dayKey } from "@/lib/dates";
import { getDb } from "@/lib/db/client";
import { isWarDate } from "@/lib/kv/kv";
import { getKvData, getKvPlayers, getKvStats } from "@/lib/kv/store";
import { getCurrentMembership } from "@/lib/members/roster";

const REPORT_PATH = "/kv/report";

type ReportSearchParams = Promise<{ week?: string }>;

export default function KvReportPage({
  searchParams,
}: {
  searchParams: ReportSearchParams;
}) {
  return (
    <SiteShell>
      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-md bg-surface-container-low" />
        }
      >
        <Report searchParams={searchParams} />
      </Suspense>
    </SiteShell>
  );
}

async function Report({ searchParams }: { searchParams: ReportSearchParams }) {
  await connection();
  const { clan } = await getCurrentMembership(REPORT_PATH);
  const unavailable = (message: string) => (
    <UnavailablePage title="Отчёт по КВ" message={message} />
  );

  const db = getDb();
  if (!db) return unavailable("КВ ещё не подключены к базе данных.");

  const loaded = await Promise.all([
    getKvData(db),
    getKvStats(db),
    getKvPlayers(db),
    searchParams,
  ]).catch((error) => {
    console.error("Could not load the clan war report:", error);
    return null;
  });
  if (!loaded) return unavailable("Отчёт временно недоступен.");
  const [{ wars, marks }, stats, players, { week }] = loaded;

  return (
    <KvReport
      wars={wars}
      marks={marks}
      stats={stats}
      players={players.map(({ uuid, name }) => ({ uuid, name }))}
      me={clan.member.name}
      today={dayKey(new Date())}
      initialWeek={isWarDate(week) ? week : undefined}
    />
  );
}
