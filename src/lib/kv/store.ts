import "server-only";
import { and, asc, eq, gt, gte, inArray, isNull, sql } from "drizzle-orm";
import { dayKey } from "@/lib/dates";
import type { Db } from "@/lib/db/client";
import { clanEvents, kvMarks, kvStats, kvWars, players } from "@/lib/db/schema";
import { RANK_BY_ID } from "@/lib/members/members";
import type { Lineup } from "@/lib/squads/lineup";
import type { BattleStats } from "./match-names";
import type { ClanRank } from "@/lib/stalzone/types";
import {
  withUnmarkedAsOff,
  type KvMark,
  type KvStats,
  type KvWar,
  type StageMark,
} from "./kv";
import { buildReport } from "./report";

const UNKNOWN_RANK_ORDER = 99;

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** A stay in the clan in server days, `to` being null while it lasts. Both days count. */
type Stay = { from: string; to: string | null };

/**
 * The members' stays, from the joins and leaves the tracker saw, so a member who left and came
 * back has two. The player's own row stands in for anyone the log doesn't cover.
 */
async function getStays(db: Db, uuids: string[]) {
  const stays = new Map<string, Stay[]>();
  if (uuids.length === 0) return stays;
  const [events, rows] = await Promise.all([
    db
      .select({
        uuid: clanEvents.playerUuid,
        type: clanEvents.type,
        at: clanEvents.occurredAt,
      })
      .from(clanEvents)
      .where(
        and(
          inArray(clanEvents.playerUuid, uuids),
          inArray(clanEvents.type, ["joined", "left"]),
        ),
      )
      .orderBy(asc(clanEvents.occurredAt), asc(clanEvents.id)),
    db
      .select({
        uuid: players.uuid,
        joinedAt: players.joinedAt,
        leftAt: players.leftAt,
      })
      .from(players)
      .where(inArray(players.uuid, uuids)),
  ]);
  for (const { uuid, type, at } of events) {
    const list = stays.get(uuid) ?? [];
    if (type === "joined") {
      list.push({ from: dayKey(at), to: null });
    } else {
      const last = list.at(-1);
      if (last && last.to === null) last.to = dayKey(at);
    }
    stays.set(uuid, list);
  }
  for (const { uuid, joinedAt, leftAt } of rows) {
    const list = stays.get(uuid) ?? [];
    // A member who is in the clan now has a stay that lasts.
    if (!leftAt && !list.some(({ to }) => to === null)) {
      list.push({ from: dayKey(joinedAt), to: null });
    }
    if (leftAt && list.length === 0) {
      list.push({ from: dayKey(joinedAt), to: dayKey(leftAt) });
    }
    stays.set(uuid, list);
  }
  return stays;
}

const wasInClan = (stays: Stay[] | undefined, date: string) =>
  stays?.some(({ from, to }) => from <= date && (to === null || to >= date)) ??
  false;

/** Current members who were in the clan on that day; for a day still to come, all of them. */
export async function getKvPlayersOn(db: Db, date: string) {
  const roster = await getKvPlayers(db);
  const stays = await getStays(
    db,
    roster.map(({ uuid }) => uuid),
  );
  return roster.filter(({ uuid }) => wasInClan(stays.get(uuid), date));
}

/** For a war that is over, and for a member who joins after the war was made. */
const UNPLANNED: KvMark = {
  plan: "",
  stages: [null, null, null],
  absence: "",
  reason: "",
  why: "",
};

export type KvPlayer = { uuid: string; name: string; rank: ClanRank };

export async function getKvPlayers(db: Db): Promise<KvPlayer[]> {
  const rows = await db
    .select({ uuid: players.uuid, name: players.name, rank: players.rank })
    .from(players)
    .where(isNull(players.leftAt))
    .orderBy(asc(players.joinedAt));
  const order = (rank: string) =>
    RANK_BY_ID[rank as ClanRank]?.order ?? UNKNOWN_RANK_ORDER;
  return rows
    .sort((a, b) => order(a.rank) - order(b.rank))
    .map((row) => ({ ...row, rank: row.rank as ClanRank }));
}

/** All of them, or those since a date. */
export async function getKvData(db: Db, since?: string) {
  const [wars, marks] = await Promise.all([
    db
      .select()
      .from(kvWars)
      .where(since ? gte(kvWars.date, since) : undefined)
      .orderBy(asc(kvWars.date)),
    db
      .select()
      .from(kvMarks)
      .where(since ? gte(kvMarks.warDate, since) : undefined),
  ]);
  const byWar: Record<string, Record<string, KvMark>> = {};
  for (const {
    warDate,
    playerUuid,
    plan,
    stages,
    absence,
    reason,
    why,
  } of marks) {
    byWar[warDate] ??= {};
    byWar[warDate][playerUuid] = { plan, stages, absence, reason, why };
  }
  return {
    wars: wars.map(({ date, confirmed, mandatory }): KvWar => ({
      date,
      confirmed,
      mandatory,
    })),
    marks: byWar,
  };
}

/** How players came to the wars since that date, by nickname. Only who was in any. */
export async function getAttendanceSince(db: Db, since: string) {
  const [roster, { wars, marks }] = await Promise.all([
    getKvPlayers(db),
    getKvData(db, since),
  ]);
  const { rows } = buildReport({ kind: "all" }, wars, marks, {}, roster);
  return new Map(rows.map((row) => [row.name, row]));
}

export async function getKvStats(db: Db): Promise<KvStats> {
  const rows = await db.select().from(kvStats);
  const stats: KvStats = {};
  for (const {
    warDate,
    playerUuid,
    stage,
    kills,
    deaths,
    assists,
    treasury,
    score,
  } of rows) {
    stats[warDate] ??= {};
    stats[warDate][playerUuid] ??= {};
    stats[warDate][playerUuid][stage] = {
      kills,
      deaths,
      assists,
      treasury,
      score,
    };
  }
  return stats;
}

/** Only for players who are in that war; anyone else is skipped. */
export async function saveStats(
  db: Db,
  date: string,
  stage: number,
  rows: Record<string, BattleStats>,
  updatedBy: string,
) {
  const inWar = new Set(
    (
      await db
        .select({ uuid: kvMarks.playerUuid })
        .from(kvMarks)
        .where(eq(kvMarks.warDate, date))
    ).map(({ uuid }) => uuid),
  );
  const values = Object.entries(rows)
    .filter(([uuid]) => inWar.has(uuid))
    .map(([playerUuid, stats]) => ({
      warDate: date,
      playerUuid,
      stage,
      ...stats,
      updatedBy,
      updatedAt: new Date(),
    }));
  if (values.length === 0) return 0;
  await db
    .insert(kvStats)
    .values(values)
    .onConflictDoUpdate({
      target: [kvStats.warDate, kvStats.playerUuid, kvStats.stage],
      set: {
        kills: sql`excluded.kills`,
        deaths: sql`excluded.deaths`,
        assists: sql`excluded.assists`,
        treasury: sql`excluded.treasury`,
        score: sql`excluded.score`,
        updatedBy: sql`excluded.updated_by`,
        updatedAt: sql`excluded.updated_at`,
      },
    });
  return values.length;
}

/** Copies today's lineup, so that later lineup changes don't rewrite past wars. */
function firstMark(name: string, lineup: Lineup): KvMark {
  const plan =
    lineup.squads.find(({ players }) => players.includes(name))?.name ?? "";
  const reason = lineup.absentReason.find((entry) => entry.name === name);
  const isAbsent = Boolean(reason) || lineup.absentNo.includes(name);
  const stages: StageMark[] = isAbsent
    ? ["off", "off", "off"]
    : [null, null, null];
  return {
    plan,
    stages,
    absence: isAbsent ? (reason?.reason.trim() ? "reason" : "no") : "",
    reason: reason?.reason ?? "",
    why: "",
  };
}

/**
 * False if that date already has a war. Only who was in the clan that day is in it, and today's
 * lineup is only copied into a war that isn't over.
 */
export async function createWar(
  db: Db,
  date: string,
  lineup: Lineup,
  mandatory: boolean,
  createdBy: string,
): Promise<boolean> {
  const roster = await getKvPlayersOn(db, date);
  const isOver = date < dayKey(new Date());
  return db.transaction(async (tx) => {
    const created = await tx
      .insert(kvWars)
      .values({ date, mandatory, createdBy })
      .onConflictDoNothing()
      .returning({ date: kvWars.date });
    if (created.length === 0) return false;
    if (roster.length > 0) {
      await tx.insert(kvMarks).values(
        roster.map(({ uuid, name }) => ({
          warDate: date,
          playerUuid: uuid,
          updatedBy: createdBy,
          ...(isOver ? UNPLANNED : firstMark(name, lineup)),
        })),
      );
    }
    return true;
  });
}

/** A member who joins goes into the wars that aren't confirmed yet, from the day they joined. */
export async function addToOpenWars(tx: Tx, uuid: string, joinedAt: Date) {
  const open = await tx
    .select({ date: kvWars.date })
    .from(kvWars)
    .where(
      and(eq(kvWars.confirmed, false), gte(kvWars.date, dayKey(joinedAt))),
    );
  if (open.length === 0) return;
  await tx
    .insert(kvMarks)
    .values(
      open.map(({ date }) => ({
        warDate: date,
        playerUuid: uuid,
        updatedBy: "tracker",
        ...UNPLANNED,
      })),
    )
    .onConflictDoNothing();
}

/**
 * A member who leaves comes out of the wars that aren't confirmed yet and are after the day
 * they left: confirming would mark them absent with no reason, which would show if they came back.
 */
export async function removeFromOpenWars(tx: Tx, uuid: string, leftAt: Date) {
  const later = tx
    .select({ date: kvWars.date })
    .from(kvWars)
    .where(and(eq(kvWars.confirmed, false), gt(kvWars.date, dayKey(leftAt))));
  await tx
    .delete(kvStats)
    .where(and(eq(kvStats.playerUuid, uuid), inArray(kvStats.warDate, later)));
  await tx
    .delete(kvMarks)
    .where(and(eq(kvMarks.playerUuid, uuid), inArray(kvMarks.warDate, later)));
}

export async function deleteWar(db: Db, date: string) {
  await db.transaction(async (tx) => {
    await tx.delete(kvStats).where(eq(kvStats.warDate, date));
    await tx.delete(kvMarks).where(eq(kvMarks.warDate, date));
    await tx.delete(kvWars).where(eq(kvWars.date, date));
  });
}

export type MarkUpdate = Omit<KvMark, "plan">;

export async function saveMarks(
  db: Db,
  date: string,
  updates: Record<string, MarkUpdate>,
  updatedBy: string,
) {
  await db.transaction(async (tx) => {
    for (const [playerUuid, update] of Object.entries(updates)) {
      await tx
        .update(kvMarks)
        .set({ ...update, updatedBy, updatedAt: new Date() })
        .where(
          and(eq(kvMarks.warDate, date), eq(kvMarks.playerUuid, playerUuid)),
        );
    }
  });
}

/**
 * Fills in what is still unmarked here, on the current rows, so that a page opened
 * earlier can't overwrite marks another officer has saved since.
 */
export async function confirmWar(db: Db, date: string, updatedBy: string) {
  return db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(kvMarks)
      .where(eq(kvMarks.warDate, date))
      .for("update");

    const marks: Record<string, KvMark> = {};
    let filled = 0;
    for (const { playerUuid, plan, stages, absence, reason, why } of rows) {
      const mark = { plan, stages, absence, reason, why };
      const finished = withUnmarkedAsOff(mark);
      marks[playerUuid] = finished;
      if (finished === mark) continue;
      filled++;
      await tx
        .update(kvMarks)
        .set({
          stages: finished.stages,
          absence: finished.absence,
          updatedBy,
          updatedAt: new Date(),
        })
        .where(
          and(eq(kvMarks.warDate, date), eq(kvMarks.playerUuid, playerUuid)),
        );
    }
    await tx
      .update(kvWars)
      .set({ confirmed: true })
      .where(eq(kvWars.date, date));
    return { marks, filled };
  });
}

export async function warExists(db: Db, date: string) {
  const rows = await db
    .select({ date: kvWars.date })
    .from(kvWars)
    .where(inArray(kvWars.date, [date]));
  return rows.length > 0;
}
