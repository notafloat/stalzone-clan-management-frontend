import { connection, NextResponse } from "next/server";
import { getLobbyHost } from "@/lib/map3d/access";
import { getGuestLinks } from "@/lib/map3d/guests-store";

/** The lobbies that a member may manage, and who came to them. */
export async function GET() {
  await connection();
  const lobbies = await getLobbyHost();
  if (!lobbies) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json(await getGuestLinks(lobbies.db, lobbies.host), {
    headers: { "Cache-Control": "no-store" },
  });
}
