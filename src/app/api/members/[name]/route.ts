import { connection, NextResponse } from "next/server";
import type { PlayerDetails } from "@/components/members/use-player-details";
import { getSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { gearState, getPlayerGear } from "@/lib/gear/store";
import { logFailure } from "@/lib/log-failure";
import { getGameStats } from "@/lib/members/game-stats";
import {
  getPublicProfile,
  getRoster,
  loadMembership,
} from "@/lib/members/roster";
import { findPlayerByName } from "@/lib/members/store";

async function loadGear(name: string) {
  const db = getDb();
  const player = db && (await findPlayerByName(db, name));
  return player && gearState(await getPlayerGear(db, player.uuid), Date.now());
}

/** What the roster's sheet shows of a player besides the roster itself. Never their note. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  await connection();
  const session = await getSession();
  const clan =
    session && (await loadMembership(session.accessToken, session.characterId));
  if (!clan) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { name } = await params;
  const members = await getRoster("/members", { lastLogins: false });
  if (!members.some((member) => member.name === name)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const [profile, gear] = await Promise.all([
    getPublicProfile(name).catch(logFailure("load the profile")),
    loadGear(name).catch(logFailure("load the gear")),
  ]);
  return NextResponse.json(
    { stats: profile && getGameStats(profile), gear } satisfies PlayerDetails,
    { headers: { "Cache-Control": "no-store" } },
  );
}
