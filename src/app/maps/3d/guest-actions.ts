"use server";

import { getDb, type Db } from "@/lib/db/client";
import { parseLinkName, termOf } from "@/lib/map3d/guests";
import {
  addLink,
  admitGuest,
  deleteGuest,
  deleteLink,
  getGuestLinks,
  setLinkOpen,
  turnAwayGuest,
  type Host,
} from "@/lib/map3d/guests-store";
import { hasFullAccess } from "@/lib/members/access";
import { getCurrentMembership } from "@/lib/members/roster";

/**
 * Any member of the clan has lobbies of their own, and the leader and colonels manage all of them.
 * These are callable by anyone who can reach the site, so each one checks that live. They answer
 * with the lobbies that the member manages, or null.
 */
async function change(
  isValid: boolean,
  make: (db: Db, host: Host) => Promise<unknown>,
) {
  const db = getDb();
  if (!db) return null;
  const { session, clan } = await getCurrentMembership("/maps/3d", {
    live: true,
  });
  if (!session.characterId || !isValid) return null;
  const { name, rank } = clan.member;
  const host = {
    characterId: session.characterId,
    name,
    managesAll: hasFullAccess(rank),
  };
  if ((await make(db, host)) === false) return null;
  return getGuestLinks(db, host);
}

const isId = (value: unknown): value is string => typeof value === "string";

export async function createGuestLink(value: unknown) {
  const name = parseLinkName(value);
  return change(name !== null, (db, host) => addLink(db, host, name!));
}

export async function openGuestLink(id: unknown, isOpen: unknown) {
  return change(isId(id) && typeof isOpen === "boolean", (db, host) =>
    setLinkOpen(db, host, id as string, isOpen as boolean),
  );
}

export async function removeGuestLink(id: unknown) {
  return change(isId(id), (db, host) => deleteLink(db, host, id as string));
}

export async function letGuestIn(id: unknown, value: unknown) {
  const term = termOf(value);
  return change(isId(id) && term !== null, (db, host) =>
    admitGuest(db, host, id as string, term!.id),
  );
}

export async function turnGuestAway(id: unknown) {
  return change(isId(id), (db, host) => turnAwayGuest(db, host, id as string));
}

export async function forgetGuest(id: unknown) {
  return change(isId(id), (db, host) => deleteGuest(db, host, id as string));
}
