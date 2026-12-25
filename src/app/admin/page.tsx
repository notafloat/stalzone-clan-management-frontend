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
import { hasFullAccess } from "@/lib/members/access";
import { getAccessList } from "@/lib/members/access-store";
import {
  getCurrentMembership,
  getPermissions,
  getRoster,
} from "@/lib/members/roster";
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
        supporting="Шаблоны отрядов и правила клана"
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
  const membership = await getCurrentMembership(ADMIN_PATH);
  const permissions = await getPermissions(membership);
  const { name, rank } = membership.clan.member;

  // Settings are only loaded after this check, so they never reach anyone else's browser.
  if (!permissions.has("settings")) {
    return (
      <section className="max-w-140 rounded-md bg-surface-container-low p-6">
        <h2 className="text-title-medium">Нет доступа</h2>
        <p className="mt-2 mb-4 text-body-medium text-on-surface-variant">
          Настройки открыты лидеру, полковникам и тем, кому они дали доступ.
          Звание берётся из игры.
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
    access,
    { tab },
  ] = await Promise.all([
    getRoster(ADMIN_PATH),
    getAbsenceRules(),
    getKvRules(),
    getTemplateSettings(),
    getLineup(db),
    getKvData(db),
    hasFullAccess(rank) ? getAccessList(db) : null,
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
      access={access}
      me={name}
      canApplyTemplates={permissions.has("squads")}
    />
  );
}
