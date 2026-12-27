import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { getSession } from "@/lib/auth/session";
import { getDb, type Db } from "@/lib/db/client";
import { APP_URL } from "@/lib/env";
import { logFailure } from "@/lib/log-failure";
import { hasFullAccess } from "@/lib/members/access";
import { loadMembership } from "@/lib/members/roster";
import { findGuest, type Host } from "./guests-store";

/** For the map's endpoints: who asks, or null if they aren't in the clan. */
export async function getMapVisitor() {
  const session = await getSession();
  if (!session?.characterId) return null;
  const clan = await loadMembership(
    session.accessToken,
    session.characterId,
  ).catch(logFailure("check who opens the 3D map"));
  return clan ? { session, clan, characterId: session.characterId } : null;
}

/** For reading the lobbies: null unless a member of the clan asks. */
export async function getLobbyHost(): Promise<{ db: Db; host: Host } | null> {
  const db = getDb();
  const visitor = db && (await getMapVisitor());
  if (!visitor) return null;
  const { characterId, clan } = visitor;
  const { name, rank } = clan.member;
  return { db, host: { characterId, name, managesAll: hasFullAccess(rank) } };
}

const GUEST_COOKIE = "stalzone_map_guest";
/** Browsers don't keep one for longer. */
const GUEST_COOKIE_SECONDS = 400 * 24 * 60 * 60;

/** Who asked to be let in from this browser, whatever came of it. */
export const getGuest = cache(async () => {
  const key = (await cookies()).get(GUEST_COOKIE)?.value;
  const db = getDb();
  return db && key ? findGuest(db, key) : null;
});

export async function rememberGuest(key: string) {
  (await cookies()).set(GUEST_COOKIE, key, {
    httpOnly: true,
    secure: APP_URL?.startsWith("https://") ?? true,
    sameSite: "lax",
    path: "/",
    maxAge: GUEST_COOKIE_SECONDS,
  });
}

/** Null unless they may be on the map right now. */
export async function getAdmittedGuest() {
  const guest = await getGuest();
  return guest?.state === "admitted" ? guest : null;
}

const REMEMBER_MS = 5 * 60 * 1000;
const admitted = new Map<string, { until: number; answer: Promise<boolean> }>();

/**
 * Whether to give the map's files to who asks. The map is a hundred files at once, and without fresh
 * data from the tracker each of them would wait for the game's API, so a yes counts for a while.
 */
async function isMemberLoading() {
  const session = await getSession();
  if (!session?.characterId) return false;
  // With the token, or a session that isn't checked yet could use the yes of another one.
  const key = `${session.characterId} ${session.accessToken}`;
  const now = Date.now();
  const known = admitted.get(key);
  if (known && known.until > now) return known.answer;

  for (const [other, { until }] of admitted) {
    if (until <= now) admitted.delete(other);
  }
  const answer = getMapVisitor().then((visitor) => visitor !== null);
  const entry = { until: now + REMEMBER_MS, answer };
  admitted.set(key, entry);
  const isAdmitted = await answer.catch(() => false);
  if (!isAdmitted && admitted.get(key) === entry) admitted.delete(key);
  return isAdmitted;
}

/** Guests are looked up each time, so that closing the map to one of them counts at once. */
export const mayLoadMap = async () =>
  (await isMemberLoading()) || (await getAdmittedGuest()) !== null;
