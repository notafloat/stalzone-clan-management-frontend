import { connection, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { getRoster, loadMembership } from "@/lib/members/roster";

/** The clan's players, for the search of the whole site. */
export async function GET() {
  await connection();
  const session = await getSession();
  const clan =
    session && (await loadMembership(session.accessToken, session.characterId));
  if (!clan) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const members = await getRoster("/members", { lastLogins: false });
  return NextResponse.json(
    { members: members.map(({ name, rank }) => ({ name, rank })) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
