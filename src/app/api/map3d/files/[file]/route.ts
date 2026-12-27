import { connection, NextResponse } from "next/server";
import { mayLoadMap } from "@/lib/map3d/access";
import { readMapFile } from "@/lib/map3d/files";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ file: string }> },
) {
  await connection();
  if (!(await mayLoadMap())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { file } = await params;
  const data = await readMapFile(file);
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const isPicture = file.endsWith(".webp");
  return new NextResponse(data, {
    headers: {
      "Content-Type": isPicture ? "image/webp" : "application/octet-stream",
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
