import { connection, NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { getGuest } from "@/lib/map3d/access";
import { countGuests } from "@/lib/map3d/guests-store";

/** For a guest's own page: whether they are let in, and until when. */
export async function GET() {
  await connection();
  const guest = await getGuest();
  const db = getDb();
  const lobby =
    db && guest?.state === "waiting"
      ? await countGuests(db, guest.linkId)
      : null;
  return NextResponse.json(
    {
      state: guest?.state ?? null,
      expiresAt: guest?.expiresAt ?? null,
      lobby,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
