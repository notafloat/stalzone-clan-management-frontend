import "server-only";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { map3dLinks, playerAccess, players } from "@/lib/db/schema";
import type { ClanRank } from "@/lib/stalzone/types";
import {
  ALL_PERMISSIONS,
  type AccessChanges,
  type PlayerAccess,
} from "./access";

/** What was opened to the player of this character. */
export async function getGrants(db: Db, characterId: string) {
  // Never by nickname: those change hands, and access must not go along.
  const rows = await db
    .select({ permission: playerAccess.permission })
    .from(playerAccess)
    .innerJoin(players, eq(players.uuid, playerAccess.playerUuid))
    .where(and(eq(players.characterId, characterId), isNull(players.leftAt)));
  return rows.map(({ permission }) => permission);
}

/** Everyone in the clan. Only for the leader and colonels: the caller must check the rank first. */
export async function getAccessList(db: Db): Promise<PlayerAccess[]> {
  const rows = await db
    .select({
      uuid: players.uuid,
      name: players.name,
      rank: players.rank,
      permission: playerAccess.permission,
      grantedBy: playerAccess.grantedBy,
      grantedAt: playerAccess.grantedAt,
    })
    .from(players)
    .leftJoin(playerAccess, eq(playerAccess.playerUuid, players.uuid))
    .where(isNull(players.leftAt))
    .orderBy(asc(players.name), asc(playerAccess.grantedAt));

  const byUuid = new Map<string, PlayerAccess>();
  for (const { uuid, name, rank, permission, grantedBy, grantedAt } of rows) {
    const player = byUuid.get(uuid) ?? {
      uuid,
      name,
      rank: rank as ClanRank,
      grants: [],
    };
    byUuid.set(uuid, player);
    if (permission && grantedBy && grantedAt) {
      player.grants.push({ permission, by: grantedBy, at: grantedAt });
    }
  }
  return [...byUuid.values()];
}

/**
 * Saves only what changed, so that two people at it don't undo each other's changes.
 * False, with nothing saved, if any of the players isn't in the clan.
 */
export const writeAccess = (
  db: Db,
  changes: AccessChanges,
  grantedBy: string,
): Promise<boolean> =>
  db.transaction(async (tx) => {
    const uuids = Object.keys(changes);
    if (uuids.length === 0) return true;
    // The lock makes the tracker wait, which takes the access of those who leave.
    const known = await tx
      .select({ uuid: players.uuid })
      .from(players)
      .where(and(inArray(players.uuid, uuids), isNull(players.leftAt)))
      .orderBy(asc(players.uuid))
      .for("update");
    if (known.length !== uuids.length) return false;

    for (const [playerUuid, permissions] of Object.entries(changes)) {
      const opened = ALL_PERMISSIONS.filter((id) => permissions[id] === true);
      const closed = ALL_PERMISSIONS.filter((id) => permissions[id] === false);
      if (opened.length > 0) {
        await tx
          .insert(playerAccess)
          .values(
            opened.map((permission) => ({ playerUuid, permission, grantedBy })),
          )
          .onConflictDoNothing();
      }
      if (closed.length > 0) {
        await tx
          .delete(playerAccess)
          .where(
            and(
              eq(playerAccess.playerUuid, playerUuid),
              inArray(playerAccess.permission, closed),
            ),
          );
      }
    }
    return true;
  });

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * For a player who left: they don't get it back by joining again. Their lobbies close too, or they
 * could stay on the 3D map as a guest of their own.
 */
export async function removeAccess(tx: Tx, playerUuid: string) {
  await tx.delete(playerAccess).where(eq(playerAccess.playerUuid, playerUuid));
  const theirCharacter = tx
    .select({ id: players.characterId })
    .from(players)
    .where(eq(players.uuid, playerUuid));
  await tx
    .update(map3dLinks)
    .set({ closedAt: new Date() })
    .where(
      and(
        inArray(map3dLinks.ownerId, theirCharacter),
        isNull(map3dLinks.closedAt),
      ),
    );
}
