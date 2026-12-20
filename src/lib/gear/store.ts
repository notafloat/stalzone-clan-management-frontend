import "server-only";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Session } from "@/lib/auth/session";
import { daysBetween } from "@/lib/dates";
import type { Db } from "@/lib/db/client";
import { gearItems, playerGear, players } from "@/lib/db/schema";
import { getKvPlayers } from "@/lib/kv/store";
import { isOfficerRank } from "@/lib/members/members";
import { getMemberTags } from "@/lib/members/store";
import type { CharacterClanInfo } from "@/lib/stalzone/types";
import type { GearRow, GearState } from "./clan-gear";
import { mergeContents, NO_CONTENTS } from "./contents";
import type { GearChanges, GearEntry } from "./entries";
import {
  compareGear,
  type ArtefactEntry,
  type CatalogItem,
  type GearSource,
  type PlayerGear,
} from "./gear";

const GEAR_COLUMNS = {
  id: gearItems.id,
  kind: gearItems.kind,
  category: gearItems.category,
  name: gearItems.name,
  rank: gearItems.rank,
  level: playerGear.level,
  artefacts: playerGear.artefacts,
  totals: playerGear.totals,
  source: playerGear.source,
  confirmedAt: playerGear.confirmedAt,
  confirmedBy: playerGear.confirmedBy,
};

type StoredGear = Omit<PlayerGear, "artefacts"> & {
  artefacts: ArtefactEntry[];
};

/** Best first, with the names of the artefacts. */
async function withArtefacts<T extends StoredGear>(db: Db, gear: T[]) {
  const ids = new Set(
    gear.flatMap(({ artefacts }) => artefacts.map(({ itemId }) => itemId)),
  );
  const items =
    ids.size > 0
      ? await db
          .select({ id: gearItems.id, name: gearItems.name })
          .from(gearItems)
          .where(inArray(gearItems.id, [...ids]))
      : [];
  const names = new Map(items.map(({ id, name }) => [id, name]));
  return gear
    .map((item) => ({
      ...item,
      artefacts: item.artefacts.map((artefact) => ({
        ...artefact,
        name: names.get(artefact.itemId) ?? artefact.itemId,
      })),
    }))
    .sort(compareGear);
}

export const getCatalog = (db: Db): Promise<CatalogItem[]> =>
  db
    .select({
      id: gearItems.id,
      kind: gearItems.kind,
      category: gearItems.category,
      name: gearItems.name,
      rank: gearItems.rank,
      aliases: gearItems.aliases,
    })
    .from(gearItems)
    .orderBy(asc(gearItems.name));

export async function getGearKinds(db: Db) {
  const items = await db
    .select({ id: gearItems.id, kind: gearItems.kind })
    .from(gearItems);
  return new Map(items.map(({ id, kind }) => [id, kind]));
}

/** Members may change their own gear, officers and above that of anyone in the clan. */
export const getEditablePlayers = (
  db: Db,
  { session, clan }: { session: Session; clan: CharacterClanInfo },
) =>
  db
    .select({ uuid: players.uuid, name: players.name })
    .from(players)
    .where(
      and(
        isNull(players.leftAt),
        isOfficerRank(clan.member.rank)
          ? undefined
          : eq(players.characterId, session.characterId ?? ""),
      ),
    )
    .orderBy(asc(players.name));

/** Best first. Leaves out items that aren't in the item database. */
export async function getPlayerGear(
  db: Db,
  playerUuid: string,
): Promise<PlayerGear[]> {
  const gear = await db
    .select(GEAR_COLUMNS)
    .from(playerGear)
    .innerJoin(gearItems, eq(gearItems.id, playerGear.itemId))
    .where(eq(playerGear.playerUuid, playerUuid));
  return withArtefacts(db, gear);
}

/** The same by the game's character. Empty for one the tracker hasn't seen. */
export async function getCharacterGear(db: Db, characterId: string) {
  const [player] = await db
    .select({ uuid: players.uuid })
    .from(players)
    .where(eq(players.characterId, characterId))
    .limit(1);
  return player ? getPlayerGear(db, player.uuid) : [];
}

export function gearState(gear: PlayerGear[], now: number): GearState {
  const updatedAt = gear.reduce<Date | null>(
    (latest, { confirmedAt }) =>
      latest && latest > confirmedAt ? latest : confirmedAt,
    null,
  );
  return { gear, updatedAt, daysSinceUpdate: daysBetween(updatedAt, now) };
}

/**
 * Everyone in the clan, in the order of the roster, with their gear.
 * Call after `await connection()`, because it reads the current time.
 */
export async function getClanGear(db: Db): Promise<GearRow[]> {
  const [roster, tags, rows] = await Promise.all([
    getKvPlayers(db),
    getMemberTags(db),
    db
      .select({ playerUuid: playerGear.playerUuid, ...GEAR_COLUMNS })
      .from(playerGear)
      .innerJoin(gearItems, eq(gearItems.id, playerGear.itemId))
      .innerJoin(players, eq(players.uuid, playerGear.playerUuid))
      .where(isNull(players.leftAt)),
  ]);
  const byPlayer = new Map<string, PlayerGear[]>();
  for (const { playerUuid, ...gear } of await withArtefacts(db, rows)) {
    const list = byPlayer.get(playerUuid);
    if (list) list.push(gear);
    else byPlayer.set(playerUuid, [gear]);
  }

  const now = Date.now();
  return roster.map((player) => ({
    ...player,
    tags: tags.get(player.name) ?? [],
    ...gearState(byPlayer.get(player.uuid) ?? [], now),
  }));
}

/**
 * Adds items, or updates ones already there. Only ever raises a level: gear can't be
 * downgraded in the game, so a lower one comes from an older operation or screenshot. An
 * operation is newer proof of an item that a person confirmed, but doesn't undo that.
 */
export async function addGear(
  db: Db,
  playerUuid: string,
  items: (GearEntry & { confirmedAt: Date })[],
  source: GearSource,
  confirmedBy: string | null,
) {
  if (items.length === 0) return;
  const isConfirming =
    source === "game"
      ? sql`false`
      : sql`excluded.confirmed_at > ${playerGear.confirmedAt} or ${playerGear.source} = 'game'`;
  await db.transaction(async (tx) => {
    const rows = await tx
      .select({
        itemId: playerGear.itemId,
        artefacts: playerGear.artefacts,
        totals: playerGear.totals,
      })
      .from(playerGear)
      .where(
        and(
          eq(playerGear.playerUuid, playerUuid),
          inArray(
            playerGear.itemId,
            items.map(({ itemId }) => itemId),
          ),
        ),
      )
      .for("update");
    const known = new Map(rows.map((row) => [row.itemId, row]));
    await tx
      .insert(playerGear)
      .values(
        items.map((item) => ({
          ...item,
          ...mergeContents(known.get(item.itemId) ?? NO_CONTENTS, item),
          playerUuid,
          source,
          confirmedBy,
        })),
      )
      .onConflictDoUpdate({
        target: [playerGear.playerUuid, playerGear.itemId],
        set: {
          level: sql`greatest(${playerGear.level}, excluded.level)`,
          artefacts: sql`excluded.artefacts`,
          totals: sql`excluded.totals`,
          source: sql`case when ${isConfirming} then excluded.source else ${playerGear.source} end`,
          confirmedBy: sql`case when ${isConfirming} then excluded.confirmed_by else ${playerGear.confirmedBy} end`,
          confirmedAt: sql`greatest(${playerGear.confirmedAt}, excluded.confirmed_at)`,
        },
      });
  });
}

/** Saves exactly what a person entered. */
export async function writeGear(
  db: Db,
  playerUuid: string,
  { set, removed }: GearChanges,
  confirmedBy: string,
) {
  const confirmedAt = new Date();
  await db.transaction(async (tx) => {
    if (removed.length > 0) {
      await tx
        .delete(playerGear)
        .where(
          and(
            eq(playerGear.playerUuid, playerUuid),
            inArray(playerGear.itemId, removed),
          ),
        );
    }
    if (set.length > 0) {
      await tx
        .insert(playerGear)
        .values(
          set.map((entry) => ({
            ...entry,
            playerUuid,
            source: "manual" as const,
            confirmedAt,
            confirmedBy,
          })),
        )
        .onConflictDoUpdate({
          target: [playerGear.playerUuid, playerGear.itemId],
          set: {
            level: sql`excluded.level`,
            artefacts: sql`excluded.artefacts`,
            totals: sql`excluded.totals`,
            source: sql`excluded.source`,
            confirmedAt: sql`excluded.confirmed_at`,
            confirmedBy: sql`excluded.confirmed_by`,
          },
        });
    }
  });
}
