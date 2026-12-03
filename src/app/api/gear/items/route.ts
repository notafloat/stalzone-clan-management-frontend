import { connection, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { getCatalog } from "@/lib/gear/store";

/** Every item a player can have. Pages only load it once someone adds gear. */
export async function GET() {
  await connection();
  if (!(await getSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = getDb();
  const items = db ? await getCatalog(db) : [];
  return NextResponse.json(
    { items },
    { headers: { "Cache-Control": "private, max-age=600" } },
  );
}
