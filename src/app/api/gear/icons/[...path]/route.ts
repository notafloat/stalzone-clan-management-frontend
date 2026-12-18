import { connection, NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { fetchGearFile, parseItemPath } from "@/lib/gear/data";

const CACHE_SECONDS = 30 * 24 * 60 * 60;

/** Passes on EXBO's icons, so that members' browsers don't depend on GitHub's limits. */
export async function GET(
  _req: NextRequest,
  { params }: RouteContext<"/api/gear/icons/[...path]">,
) {
  await connection();
  if (!(await getSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const item = parseItemPath((await params).path, { anyItem: true });
  const res =
    item &&
    (await fetchGearFile(
      `icons/${item.category}/${item.id}.png`,
      CACHE_SECONDS,
    ));
  if (!res) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return new NextResponse(await res.arrayBuffer(), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": `private, max-age=${CACHE_SECONDS}`,
    },
  });
}
