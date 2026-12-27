import { connection, NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { getAdmittedGuest, getMapVisitor } from "@/lib/map3d/access";
import { guestLabel } from "@/lib/map3d/guests";
import { getOpenLinks, type Guest } from "@/lib/map3d/guests-store";
import { liveAddress, signLiveToken } from "@/lib/map3d/live-token";
import { canLead, CLAN_ROOM, guestRoom, isRoom } from "@/lib/map3d/rooms";
import { getPermissions } from "@/lib/members/roster";
import { getLineup } from "@/lib/squads/store";

/** Guests are asked about this often, as the map can be closed to them at any time. */
const GUEST_CONNECTION_MS = 10 * 60 * 1000;

const answer = (token: string) =>
  NextResponse.json(
    { url: liveAddress(), token },
    { headers: { "Cache-Control": "no-store" } },
  );

const guestToken = ({ id, name, linkId, expiresAt }: Guest) =>
  signLiveToken({
    player: `guest:${id}`,
    name: guestLabel(name),
    room: guestRoom(linkId),
    canClear: false,
    canLead: false,
    endsAt: Math.min(
      Date.now() + GUEST_CONNECTION_MS,
      expiresAt?.getTime() ?? Infinity,
    ),
  });

/** Where the browser connects to be on the map with the others, and its pass for that. */
export async function GET(req: NextRequest) {
  await connection();
  const visitor = await getMapVisitor();
  if (!visitor) {
    // Whichever room they ask for, there is only one for them.
    const guest = await getAdmittedGuest();
    return guest
      ? answer(guestToken(guest))
      : NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const room = req.nextUrl.searchParams.get("room") ?? CLAN_ROOM;
  const db = getDb();
  const [saved, links] = db
    ? await Promise.all([getLineup(db), getOpenLinks(db)])
    : [null, []];
  if (!isRoom(room, saved?.lineup.squads ?? [], links)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const permissions = await getPermissions(visitor);
  const token = signLiveToken({
    player: visitor.characterId,
    name: visitor.clan.member.name,
    room,
    canClear: permissions.has("maps"),
    canLead: canLead(room, permissions.has("maps")),
  });
  return answer(token);
}
