import "server-only";
import {
  and,
  asc,
  countDistinct,
  eq,
  isNull,
  lte,
  max,
  or,
  sql,
} from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { clanEvents, gearItems, players } from "@/lib/db/schema";
import { GEAR_DATA_URL } from "@/lib/env";
import { REGION } from "@/lib/members/members";
import { fetchStalzonePublic } from "@/lib/stalzone/client";
import type {
  OperationSession,
  OperationSessionListing,
} from "@/lib/stalzone/types";
import { NO_CONTENTS } from "./contents";
import { GEAR_KINDS } from "./gear";
import { parseListing } from "./listing";
import {
  itemsFromSessions,
  namePeriods,
  periodsSince,
  type NamePeriod,
} from "./operations";
import { addGear } from "./store";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const REQUEST_TIMEOUT_MS = 30_000;
/** A list with fewer items than this is broken, not a smaller game. */
const MIN_ITEMS = 100;
/** Spreads the clan over several runs, so that none of them gets much longer. */
const PLAYERS_PER_RUN = 8;
/** Artefacts are in the list too. */
const KIND_COUNT = GEAR_KINDS.length + 1;
/** The most the API returns at once. */
const PAGE_SIZE = 100;
const MAX_PAGES = 20;

/**
 * EXBO updates its item database with every patch, so new items appear here within a day. If a
 * whole kind is missing, the site has only just started to track it and doesn't wait that long.
 */
async function syncItems(db: Db, now: Date) {
  const [{ syncedAt, kinds }] = await db
    .select({
      syncedAt: max(gearItems.updatedAt),
      kinds: countDistinct(gearItems.kind),
    })
    .from(gearItems);
  const isFresh = syncedAt && now.getTime() - syncedAt.getTime() < DAY_MS;
  if (isFresh && kinds >= KIND_COUNT) return;

  const res = await fetch(`${GEAR_DATA_URL}/listing.json`, {
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`The item database answered ${res.status}`);
  const items = parseListing(await res.json());
  if (items.length < MIN_ITEMS) {
    throw new Error(`The item database has only ${items.length} gear items`);
  }

  await db
    .insert(gearItems)
    .values(items.map((item) => ({ ...item, updatedAt: now })))
    .onConflictDoUpdate({
      target: gearItems.id,
      set: {
        kind: sql`excluded.kind`,
        category: sql`excluded.category`,
        name: sql`excluded.name`,
        rank: sql`excluded.rank`,
        aliases: sql`excluded.aliases`,
        updatedAt: sql`excluded.updated_at`,
      },
    });
}

async function fetchSessions({ name, from, to }: NamePeriod) {
  const sessions: OperationSession[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const query = new URLSearchParams({
      username: name,
      limit: String(PAGE_SIZE),
      offset: String(page * PAGE_SIZE),
    });
    // Both compare with the end of an operation and leave out an exact match.
    if (from) query.set("after", from.toISOString());
    if (to) query.set("before", to.toISOString());
    const found = await fetchStalzonePublic<OperationSessionListing>(
      `/${REGION}/operations/sessions?${query}`,
      0,
      AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    );
    sessions.push(...found.sessions);
    if (found.sessions.length < PAGE_SIZE) break;
  }
  return sessions;
}

type DuePlayer = Pick<
  typeof players.$inferSelect,
  "uuid" | "name" | "gearSeenUntil"
>;

/** Operations are the only place where the game's API shows what players wear and carry. */
async function importOperations(db: Db, player: DuePlayer, now: Date) {
  const renames = await db
    .select({ from: clanEvents.fromValue, at: clanEvents.occurredAt })
    .from(clanEvents)
    .where(
      and(
        eq(clanEvents.playerUuid, player.uuid),
        eq(clanEvents.type, "renamed"),
      ),
    )
    .orderBy(asc(clanEvents.occurredAt), asc(clanEvents.id));
  const periods = namePeriods(
    player.name,
    renames.flatMap(({ from, at }) => (from ? [{ from, at }] : [])),
  );

  let seenUntil = player.gearSeenUntil;
  for (const period of periodsSince(periods, player.gearSeenUntil)) {
    const items = itemsFromSessions(await fetchSessions(period), period.name);
    await addGear(
      db,
      player.uuid,
      items.map(({ itemId, level, seenAt }) => ({
        itemId,
        level,
        ...NO_CONTENTS,
        confirmedAt: seenAt,
      })),
      "game",
      null,
    );
    for (const { seenAt } of items) {
      if (!seenUntil || seenAt > seenUntil) seenUntil = seenAt;
    }
  }
  await db
    .update(players)
    .set({
      gearSeenUntil: seenUntil,
      gearCheckAt: new Date(now.getTime() + DAY_MS),
    })
    .where(eq(players.uuid, player.uuid));
}

/** Part of every tracker run, though most runs find nothing due. Failures only delay the gear. */
export async function updateGear(db: Db, now: Date) {
  try {
    await syncItems(db, now);
  } catch (error) {
    console.error("Could not refresh the item list:", error);
  }

  const due = await db
    .select({
      uuid: players.uuid,
      name: players.name,
      gearSeenUntil: players.gearSeenUntil,
    })
    .from(players)
    .where(
      and(
        isNull(players.leftAt),
        or(isNull(players.gearCheckAt), lte(players.gearCheckAt, now)),
      ),
    )
    .orderBy(sql`${players.gearCheckAt} asc nulls first`)
    .limit(PLAYERS_PER_RUN);

  await Promise.all(
    due.map(async (player) => {
      try {
        await importOperations(db, player, now);
      } catch (error) {
        console.error(`Could not read operations of ${player.uuid}:`, error);
        // Others go first next time, so one player that always fails can't hold up the rest.
        await db
          .update(players)
          .set({ gearCheckAt: new Date(now.getTime() + HOUR_MS) })
          .where(eq(players.uuid, player.uuid));
      }
    }),
  );
  return due.length;
}
