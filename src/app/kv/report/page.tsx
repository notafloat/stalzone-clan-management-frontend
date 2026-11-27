import { connection } from "next/server";
import { Suspense } from "react";
import { KvReport } from "@/components/kv/KvReport";
import { SiteHeader } from "@/components/layout/SiteHeader";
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
    <div className="font-golos">
      <SiteHeader />
      <main className="mx-auto flex max-w-330 flex-col gap-4 px-[clamp(14px,3vw,32px)] pt-7 pb-28">
        <Suspense
          fallback={
            <div className="h-96 animate-pulse rounded-md border border-solid border-line bg-surface" />
          }
        >
          <Report searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function Report({ searchParams }: { searchParams: ReportSearchParams }) {
  await connection();
  const { clan } = await getCurrentMembership(REPORT_PATH);
  const unavailable = (message: string) => (
    <UnavailablePage
      eyebrow="Клановые войны"
      title="Отчёт по КВ"
      message={message}
    />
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
