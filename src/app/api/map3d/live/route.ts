import { connection, NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { getMapVisitor } from "@/lib/map3d/access";
import { liveAddress, signLiveToken } from "@/lib/map3d/live-token";
import { canLead, CLAN_ROOM, isRoom } from "@/lib/map3d/rooms";
import { getPermissions } from "@/lib/members/roster";
import { getLineup } from "@/lib/squads/store";

/** Where the browser connects to be on the map with the others, and its pass for that. */
export async function GET(req: NextRequest) {
  await connection();
  const visitor = await getMapVisitor();
  if (!visitor) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const room = req.nextUrl.searchParams.get("room") ?? CLAN_ROOM;
  const db = getDb();
  const { lineup } = db ? await getLineup(db) : { lineup: null };
  if (!isRoom(room, lineup?.squads ?? [])) {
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
  return NextResponse.json(
    { url: liveAddress(), token },
    { headers: { "Cache-Control": "no-store" } },
  );
}
