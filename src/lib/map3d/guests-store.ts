import "server-only";
import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { and, asc, count, desc, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { map3dGuests, map3dLinks } from "@/lib/db/schema";
import { APP_URL } from "@/lib/env";
import {
  guestStateOf,
  MAX_OWN_LINKS,
  type GuestLink,
  type GuestTerm,
  type GuestState,
  termOf,
} from "./guests";

const MAX_LINKS = 100;
/** Anyone with the link can ask, so what they can fill has an end. */
const MAX_WAITING = 20;
const MAX_GUESTS = 200;

const hashOf = (secret: string) =>
  createHash("sha256").update(secret).digest("hex");

/** A member of the clan, who has their own lobbies. */
export type Host = {
  characterId: string;
  name: string;
  /** The leader and colonels: they manage everybody's. */
  managesAll: boolean;
};

/** Which lobbies the host may manage. */
const linksOf = ({ characterId, managesAll }: Host) =>
  managesAll ? undefined : eq(map3dLinks.ownerId, characterId);

const theirLink = (host: Host, id: string) =>
  and(eq(map3dLinks.id, id), linksOf(host));

const theirGuest = (db: Pick<Db, "select">, host: Host, id: string) =>
  and(
    eq(map3dGuests.id, id),
    inArray(
      map3dGuests.linkId,
      db.select({ id: map3dLinks.id }).from(map3dLinks).where(linksOf(host)),
    ),
  );

export async function getGuestLinks(db: Db, host: Host): Promise<GuestLink[]> {
  const [links, guests] = await Promise.all([
    db
      .select()
      .from(map3dLinks)
      .where(linksOf(host))
      .orderBy(desc(map3dLinks.createdAt)),
    db.select().from(map3dGuests).orderBy(asc(map3dGuests.requestedAt)),
  ]);
  const now = Date.now();
  return links.map(({ id, name, token, closedAt, createdBy, createdAt }) => ({
    id,
    name,
    url: `${APP_URL}/guest/${token}`,
    isOpen: closedAt === null,
    createdBy,
    createdAt: createdAt.toISOString(),
    guests: guests
      .filter(({ linkId }) => linkId === id)
      .map(({ decision, expiresAt, requestedAt, ...guest }) => ({
        id: guest.id,
        name: guest.name,
        state: guestStateOf(
          // A closed link is shown once, not at each of its guests.
          { decision, expiresAt, isLinkOpen: true },
          now,
        ),
        expiresAt: expiresAt?.toISOString() ?? null,
        requestedAt: requestedAt.toISOString(),
        decidedBy: guest.decidedBy,
      })),
  }));
}

/** For the list of rooms: guests of one link are in one of their own. */
export const getOpenLinks = (db: Db) =>
  db
    .select({ id: map3dLinks.id, name: map3dLinks.name })
    .from(map3dLinks)
    .where(isNull(map3dLinks.closedAt))
    .orderBy(desc(map3dLinks.createdAt));

/** False if there are too many already. */
export async function addLink(db: Db, host: Host, name: string) {
  const [[all], [own]] = await Promise.all([
    db.select({ total: count() }).from(map3dLinks),
    db.select({ total: count() }).from(map3dLinks).where(linksOf(host)),
  ]);
  if (all.total >= MAX_LINKS) return false;
  if (!host.managesAll && own.total >= MAX_OWN_LINKS) return false;
  const token = randomBytes(18).toString("base64url");
  await db.insert(map3dLinks).values({
    id: randomUUID(),
    token,
    name,
    ownerId: host.characterId,
    createdBy: host.name,
  });
  return true;
}

export const setLinkOpen = (db: Db, host: Host, id: string, isOpen: boolean) =>
  db
    .update(map3dLinks)
    .set({ closedAt: isOpen ? null : new Date() })
    .where(theirLink(host, id));

/** Its guests go with it. */
export const deleteLink = (db: Db, host: Host, id: string) =>
  db.delete(map3dLinks).where(theirLink(host, id));

/** The time counts from now. */
export const admitGuest = (db: Db, host: Host, id: string, term: GuestTerm) => {
  const ms = termOf(term)!.ms;
  return db
    .update(map3dGuests)
    .set({
      decision: "admitted",
      expiresAt: ms === null ? null : new Date(Date.now() + ms),
      decidedBy: host.name,
    })
    .where(theirGuest(db, host, id));
};

/** Refuses whoever waits, and closes the map to whoever was let in. */
export const turnAwayGuest = (db: Db, host: Host, id: string) =>
  db.transaction(async (tx) => {
    const [guest] = await tx
      .select({ decision: map3dGuests.decision })
      .from(map3dGuests)
      .where(theirGuest(tx, host, id))
      .for("update");
    if (!guest) return;
    await tx
      .update(map3dGuests)
      .set({
        decision: guest.decision === "admitted" ? "closed" : "refused",
        expiresAt: null,
        decidedBy: host.name,
      })
      .where(eq(map3dGuests.id, id));
  });

export const deleteGuest = (db: Db, host: Host, id: string) =>
  db.delete(map3dGuests).where(theirGuest(db, host, id));

/** Null for a link that is closed or never was. */
export async function findOpenLink(db: Db, token: string) {
  const [link] = await db
    .select({ id: map3dLinks.id, name: map3dLinks.name })
    .from(map3dLinks)
    .where(and(eq(map3dLinks.token, token), isNull(map3dLinks.closedAt)));
  return link ?? null;
}

export type Guest = {
  id: string;
  linkId: string;
  /** Of the lobby. */
  linkName: string;
  name: string;
  state: GuestState;
  expiresAt: Date | null;
};

/** Whose key this is: what `addGuest` gave to their browser. */
export async function findGuest(db: Db, key: string): Promise<Guest | null> {
  const [id, secret] = key.split(".");
  if (!id || !secret) return null;
  const [row] = await db
    .select({
      guest: map3dGuests,
      linkName: map3dLinks.name,
      closedAt: map3dLinks.closedAt,
    })
    .from(map3dGuests)
    .innerJoin(map3dLinks, eq(map3dLinks.id, map3dGuests.linkId))
    .where(eq(map3dGuests.id, id));
  if (!row) return null;
  const { guest, linkName, closedAt } = row;
  const isTheirs = timingSafeEqual(
    Buffer.from(hashOf(secret)),
    Buffer.from(guest.secretHash),
  );
  if (!isTheirs) return null;
  const { linkId, name, decision, expiresAt } = guest;
  const isLinkOpen = closedAt === null;
  const state = guestStateOf({ decision, expiresAt, isLinkOpen }, Date.now());
  return { id, linkId, linkName, name, state, expiresAt };
}

/** For those who wait: how many there are, without their names. */
export async function countGuests(db: Db, linkId: string) {
  const rows = await db
    .select({
      decision: map3dGuests.decision,
      expiresAt: map3dGuests.expiresAt,
    })
    .from(map3dGuests)
    .where(eq(map3dGuests.linkId, linkId));
  const now = Date.now();
  const states = rows.map((row) =>
    guestStateOf({ ...row, isLinkOpen: true }, now),
  );
  return {
    waiting: states.filter((state) => state === "waiting").length,
    admitted: states.filter((state) => state === "admitted").length,
  };
}

/** The key for their browser, or null if too many have asked already. */
export async function addGuest(db: Db, linkId: string, name: string) {
  const ofLink = eq(map3dGuests.linkId, linkId);
  const isWaiting = eq(map3dGuests.decision, "waiting");
  const [[all], [waiting]] = await Promise.all([
    db.select({ total: count() }).from(map3dGuests).where(ofLink),
    db
      .select({ total: count() })
      .from(map3dGuests)
      .where(and(ofLink, isWaiting)),
  ]);
  if (all.total >= MAX_GUESTS || waiting.total >= MAX_WAITING) return null;
  const id = randomUUID();
  const secret = randomBytes(32).toString("base64url");
  await db
    .insert(map3dGuests)
    .values({ id, linkId, name, secretHash: hashOf(secret) });
  return `${id}.${secret}`;
}

/** Somebody whose time is over asks for more. */
export const askAgain = (db: Db, id: string, name: string) =>
  db
    .update(map3dGuests)
    .set({
      name,
      decision: "waiting",
      expiresAt: null,
      decidedBy: null,
      requestedAt: new Date(),
    })
    .where(and(eq(map3dGuests.id, id), eq(map3dGuests.decision, "admitted")));
