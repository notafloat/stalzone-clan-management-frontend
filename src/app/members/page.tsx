import { connection } from "next/server";
import { Suspense } from "react";
import { GearView } from "@/components/gear/GearView";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { MembersHeader } from "@/components/members/MembersHeader";
import { MembersView } from "@/components/members/MembersView";
import { UnavailablePage } from "@/components/UnavailablePage";
import { getDb } from "@/lib/db/client";
import { getClanGear, getEditablePlayers } from "@/lib/gear/store";
import { isOfficerRank } from "@/lib/members/members";
import {
  getCurrentMembership,
  getDataUpdatedAt,
  getRoster,
} from "@/lib/members/roster";
import { getMemberNotes } from "@/lib/members/store";
import { getAbsenceRules } from "@/lib/settings/store";

const MEMBERS_PATH = "/members";

type MembersSearchParams = Promise<{ filter?: string; view?: string }>;

export default function MembersPage({
  searchParams,
}: {
  searchParams: MembersSearchParams;
}) {
  return (
    <div className="font-golos">
      <SiteHeader />
      <main className="mx-auto flex max-w-330 flex-col gap-4 px-[clamp(14px,3vw,32px)] pt-7 pb-26">
        <Suspense
          fallback={
            <div className="h-96 animate-pulse rounded-xl border border-line bg-surface" />
          }
        >
          <Members searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function Members({
  searchParams,
}: {
  searchParams: MembersSearchParams;
}) {
  await connection();
  const { filter, view } = await searchParams;
  return view === "gear" ? (
    <Gear />
  ) : (
    <Roster attentionOnly={filter === "attention"} />
  );
}

async function Roster({ attentionOnly }: { attentionOnly: boolean }) {
  const [{ clan }, members, updatedAt] = await Promise.all([
    getCurrentMembership(MEMBERS_PATH),
    getRoster(MEMBERS_PATH),
    getDataUpdatedAt(),
  ]);

  const rules = await getAbsenceRules();
  const db = getDb();
  const canEdit = Boolean(db) && isOfficerRank(clan.member.rank);
  // Fetched only after the rank check, so that notes never reach anyone else's browser.
  const notes =
    db && canEdit
      ? await getMemberNotes(db).catch((error) => {
          console.error("Could not load member notes:", error);
          return null;
        })
      : null;

  return (
    <>
      <MembersHeader
        clan={clan.info}
        memberCount={members.length}
        updatedAt={updatedAt}
        view="list"
      />
      <MembersView
        members={members.map((member) => {
          const saved = notes?.get(member.name);
          return {
            ...member,
            note: saved?.note ?? undefined,
            noteUpdatedBy: saved?.noteUpdatedBy ?? undefined,
          };
        })}
        initialAttentionOnly={attentionOnly}
        canEdit={canEdit}
        rules={rules}
      />
    </>
  );
}

async function Gear() {
  const membership = await getCurrentMembership(`${MEMBERS_PATH}?view=gear`);
  const { clan } = membership;
  const db = getDb();
  const loaded = db
    ? await Promise.all([
        getClanGear(db),
        getEditablePlayers(db, membership),
        getDataUpdatedAt(),
      ]).catch((error) => {
        console.error("Could not load the clan's gear:", error);
        return null;
      })
    : null;
  if (!loaded) {
    return (
      <UnavailablePage
        eyebrow="Состав клана"
        title="Снаряжение"
        message={
          db
            ? "Снаряжение временно недоступно."
            : "Снаряжение ещё не подключено к базе данных."
        }
      />
    );
  }

  const [rows, editable, updatedAt] = loaded;
  return (
    <>
      <MembersHeader
        clan={clan.info}
        memberCount={rows.length}
        updatedAt={updatedAt}
        view="gear"
      />
      <GearView
        rows={rows}
        me={clan.member.name}
        editable={editable}
        canEditTags={isOfficerRank(clan.member.rank)}
      />
    </>
  );
}
