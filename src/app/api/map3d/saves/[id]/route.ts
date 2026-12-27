import { connection, NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { getMapVisitor } from "@/lib/map3d/access";
import { isSaveId } from "@/lib/map3d/saves";
import { getSaveData } from "@/lib/map3d/saves-store";

/** What is in one plan or recording. The page itself only has their names. */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  await connection();
  if (!(await getMapVisitor())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const db = getDb();
  const data = db && isSaveId(id) ? await getSaveData(db, id) : null;
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
