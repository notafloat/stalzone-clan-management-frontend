import { connection, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { getAuctionCatalog } from "@/lib/auction/catalog";

/** Everything the auction can sell, for the search. Loaded once, when the auction is opened. */
export async function GET() {
  await connection();
  if (!(await getSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const items = await getAuctionCatalog();
  return NextResponse.json(
    { items },
    { headers: { "Cache-Control": "private, max-age=3600" } },
  );
}
