import { connection } from "next/server";
import { Suspense } from "react";
import { GearView } from "@/components/gear/GearView";
import { SiteShell } from "@/components/layout/SiteShell";
import { MembersHeader } from "@/components/members/MembersHeader";
import { MembersView } from "@/components/members/MembersView";
import { UnavailablePage } from "@/components/UnavailablePage";
import { dayKey } from "@/lib/dates";
import { getDb } from "@/lib/db/client";
import { getClanGear, getEditablePlayers } from "@/lib/gear/store";
import { getAttendanceSince } from "@/lib/kv/store";
import { logFailure } from "@/lib/log-failure";
import { dayStatuses, lastDays } from "@/lib/members/activity";
import { shiftDay } from "@/lib/members/clan-stats";
import {
  getCurrentMembership,
  getDataUpdatedAt,
  getPermissions,
  getRoster,
} from "@/lib/members/roster";
import type { RosterMember } from "@/lib/members/roster-sort";
import { getActivitySince, getMemberNotes } from "@/lib/members/store";
import { getAbsenceRules, getTrackingStart } from "@/lib/settings/store";

const MEMBERS_PATH = "/members";
/** How much of the past the roster shows. */
const ACTIVITY_DAYS = 14;
const ATTENDANCE_DAYS = 30;

type MembersSearchParams = Promise<{ view?: string }>;

export default function MembersPage({
  searchParams,
}: {
  searchParams: MembersSearchParams;
}) {
  return (
    <SiteShell width="max-w-390">
      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-md bg-surface-container-low" />
        }
      >
        <Members searchParams={searchParams} />
      </Suspense>
    </SiteShell>
  );
}

async function Members({
  searchParams,
}: {
  searchParams: MembersSearchParams;
}) {
  await connection();
  const { view } = await searchParams;
  return view === "gear" ? <Gear /> : <Roster />;
}

async function Roster() {
  const [membership, members, updatedAt, rules, trackingStart] =
    await Promise.all([
      getCurrentMembership(MEMBERS_PATH),
      getRoster(MEMBERS_PATH),
      getDataUpdatedAt(),
      getAbsenceRules(),
      getTrackingStart(),
    ]);

  const now = new Date();
  const today = dayKey(now);
  const days = lastDays(today, ACTIVITY_DAYS);
  const db = getDb();
  const permissions = await getPermissions(membership);
  const canEditNotes = Boolean(db) && permissions.has("notes");
  const [notes, activeDays, attendance] = db
    ? await Promise.all([
        // Fetched only after this check, so that notes never reach anyone else's browser.
        canEditNotes
          ? getMemberNotes(db).catch(logFailure("load the notes"))
          : null,
        getActivitySince(db, days[0]).catch(logFailure("load the activity")),
        getAttendanceSince(db, shiftDay(today, -ATTENDANCE_DAYS)).catch(
          logFailure("load the attendance"),
        ),
      ])
    : [];

  return (
    <>
      <MembersHeader
        memberCount={members.length}
        updatedAt={updatedAt}
        view="list"
      />
      <MembersView
        members={members.map((member): RosterMember => {
          const saved = notes?.get(member.name);
          const wars = attendance?.get(member.name);
          return {
            ...member,
            note: saved?.note ?? undefined,
            noteUpdatedBy: saved?.noteUpdatedBy ?? undefined,
            activity: activeDays
              ? dayStatuses(days, {
                  activeDays: activeDays.get(member.name),
                  joinedAt: member.joinTime,
                  trackingStart,
                })
              : null,
            wars: wars
              ? {
                  wars: wars.wars,
                  attendance: wars.attendance,
                  noReason: wars.noReason,
                }
              : null,
          };
        })}
        days={days}
        me={membership.clan.member.name}
        now={now.getTime()}
        canEditTags={Boolean(db) && permissions.has("tags")}
        canEditNotes={canEditNotes}
        canEditRules={Boolean(db) && permissions.has("settings")}
        rules={rules}
      />
    </>
  );
}

async function Gear() {
  const membership = await getCurrentMembership(`${MEMBERS_PATH}?view=gear`);
  const permissions = await getPermissions(membership);
  const db = getDb();
  const loaded = db
    ? await Promise.all([
        getClanGear(db),
        getEditablePlayers(db, membership.session, permissions),
        getDataUpdatedAt(),
      ]).catch(logFailure("load the clan's gear"))
    : null;
  if (!loaded) {
    return (
      <UnavailablePage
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
        memberCount={rows.length}
        updatedAt={updatedAt}
        view="gear"
      />
      <GearView
        rows={rows}
        me={membership.clan.member.name}
        editable={editable}
        canEditTags={permissions.has("tags")}
      />
    </>
  );
}
