import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AdminView } from "@/components/admin/AdminView";
import { SiteShell } from "@/components/layout/SiteShell";
import { button } from "@/components/ui/styles";
import { EmptyCard } from "@/components/UnavailablePage";
import { PageHeader } from "@/components/ui/PageHeader";
import { getDb } from "@/lib/db/client";
import { getKvData } from "@/lib/kv/store";
import { isOfficerRank } from "@/lib/members/members";
import { getCurrentMembership, getRoster } from "@/lib/members/roster";
import {
  getAbsenceRules,
  getKvRules,
  getTemplateSettings,
} from "@/lib/settings/store";
import { getLineup } from "@/lib/squads/store";

const ADMIN_PATH = "/admin";

type AdminSearchParams = Promise<{ tab?: string }>;

export default function AdminPage({
  searchParams,
}: {
  searchParams: AdminSearchParams;
}) {
  return (
    <SiteShell width="max-w-300">
      <PageHeader
        title="Настройки клана"
        supporting="Доступ: Лидер, Полковник, Офицер"
      />
      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-md bg-surface-container-low" />
        }
      >
        <Admin searchParams={searchParams} />
      </Suspense>
    </SiteShell>
  );
}

async function Admin({ searchParams }: { searchParams: AdminSearchParams }) {
  await connection();
  const { clan } = await getCurrentMembership(ADMIN_PATH);

  // Settings are only loaded after this check, so they never reach anyone else's browser.
  if (!isOfficerRank(clan.member.rank)) {
    return (
      <section className="max-w-140 rounded-md bg-surface-container-low p-6">
        <h2 className="text-title-medium">Нет доступа</h2>
        <p className="mt-2 mb-4 text-body-medium text-on-surface-variant">
          Админ-панель доступна званиям Лидер, Полковник и Офицер. Звание
          берётся из игры.
        </p>
        <Link href="/clan" className={button("tonal")}>
          На страницу клана
        </Link>
      </section>
    );
  }

  const db = getDb();
  if (!db) {
    return <EmptyCard>Настройки ещё не подключены к базе данных.</EmptyCard>;
  }

  const [
    members,
    rules,
    kvRules,
    templateSettings,
    { lineup },
    { wars },
    { tab },
  ] = await Promise.all([
    getRoster(ADMIN_PATH),
    getAbsenceRules(),
    getKvRules(),
    getTemplateSettings(),
    getLineup(db),
    getKvData(db),
    searchParams,
  ]);

  return (
    <AdminView
      initialTab={tab}
      members={members}
      initialRules={rules}
      initialKvRules={kvRules}
      initialTemplates={templateSettings}
      eventName={lineup.event}
      wars={wars}
    />
  );
}
