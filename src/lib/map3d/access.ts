import "server-only";
import { getSession } from "@/lib/auth/session";
import { logFailure } from "@/lib/log-failure";
import { loadMembership } from "@/lib/members/roster";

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

const REMEMBER_MS = 5 * 60 * 1000;
const admitted = new Map<string, { until: number; answer: Promise<boolean> }>();

/**
 * Whether to give the map's files to who asks. The map is a hundred files at once, and without fresh
 * data from the tracker each of them would wait for the game's API, so a yes counts for a while.
 */
export async function mayLoadMap() {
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
