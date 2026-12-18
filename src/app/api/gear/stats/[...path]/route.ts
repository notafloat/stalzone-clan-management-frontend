import { connection, NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { fetchGearFile, parseItemPath } from "@/lib/gear/data";
import { MAX_GEAR_LEVEL } from "@/lib/gear/gear";
import { parseItemStats } from "@/lib/gear/item-stats";

/** A patch can change an item's characteristics. */
const CACHE_SECONDS = 24 * 60 * 60;

/** What an item does at an upgrade level. There are thousands of these, so each is read when someone asks. */
export async function GET(
  req: NextRequest,
  { params }: RouteContext<"/api/gear/stats/[...path]">,
) {
  await connection();
  if (!(await getSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // Anything, as the auction shows every item.
  const item = parseItemPath((await params).path, { anyItem: true });
  const level = Number(req.nextUrl.searchParams.get("level") ?? 0);
  if (
    !item ||
    !Number.isInteger(level) ||
    level < 0 ||
    level > MAX_GEAR_LEVEL
  ) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const { category, id } = item;
  const path = level > 0 ? `_variants/${id}/${level}` : id;
  const res = await fetchGearFile(
    `items/${category}/${path}.json`,
    CACHE_SECONDS,
  );
  const stats = res && parseItemStats(await res.json().catch(() => null));
  if (!stats) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json(stats, {
    headers: { "Cache-Control": `private, max-age=${CACHE_SECONDS}` },
  });
}
