import "server-only";
import { randomUUID } from "node:crypto";
import { and, count, desc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { map3dSaves } from "@/lib/db/schema";
import type { NewSave, SaveInfo } from "./saves";

/** A recording can take up to a megabyte, and the server's disk is small. */
const MAX_SAVES = 200;

const INFO_COLUMNS = {
  id: map3dSaves.id,
  kind: map3dSaves.kind,
  name: map3dSaves.name,
  version: map3dSaves.version,
  updatedBy: map3dSaves.updatedBy,
  updatedAt: map3dSaves.updatedAt,
};

/** The newest first. */
export const getSaves = (db: Db): Promise<SaveInfo[]> =>
  db
    .select(INFO_COLUMNS)
    .from(map3dSaves)
    .orderBy(desc(map3dSaves.updatedAt), desc(map3dSaves.id));

export async function getSaveData(db: Db, id: string) {
  const [row] = await db
    .select({ data: map3dSaves.data })
    .from(map3dSaves)
    .where(eq(map3dSaves.id, id));
  return row?.data ?? null;
}

/** Null if there are too many already. */
export async function addSave(
  db: Db,
  save: NewSave,
  updatedBy: string,
): Promise<SaveInfo | null> {
  const [{ total }] = await db.select({ total: count() }).from(map3dSaves);
  if (total >= MAX_SAVES) return null;
  const [row] = await db
    .insert(map3dSaves)
    .values({ id: randomUUID(), ...save, version: 1, updatedBy })
    .returning(INFO_COLUMNS);
  return row;
}

/** Null if somebody else has saved it since `expectedVersion`, or removed it. */
export async function updateSave(
  db: Db,
  id: string,
  save: NewSave,
  expectedVersion: number,
  updatedBy: string,
): Promise<SaveInfo | null> {
  const [row] = await db
    .update(map3dSaves)
    .set({
      name: save.name,
      data: save.data,
      version: expectedVersion + 1,
      updatedBy,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(map3dSaves.id, id),
        eq(map3dSaves.kind, save.kind),
        eq(map3dSaves.version, expectedVersion),
      ),
    )
    .returning(INFO_COLUMNS);
  return row ?? null;
}

export async function deleteSave(db: Db, id: string) {
  await db.delete(map3dSaves).where(eq(map3dSaves.id, id));
}
