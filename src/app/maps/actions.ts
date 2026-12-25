"use server";

import { isPlanId, parsePlan } from "@/lib/maps/maps";
import {
  deleteCustomMap,
  deletePlan,
  getMaps,
  writePlan,
} from "@/lib/maps/store";
import { getEditorContext } from "@/lib/members/roster";

const MAPS_PATH = "/maps";

/** These are callable by anyone who can reach the site, so each one checks the access live. */
export async function saveMapPlan(plan: unknown, expectedVersion: unknown) {
  const editor = await getEditorContext(MAPS_PATH, "maps");
  if (!editor) return null;
  const parsed = parsePlan(plan, await getMaps(editor.db));
  if (!parsed) return null;
  if (!Number.isInteger(expectedVersion) || (expectedVersion as number) < 0) {
    return null;
  }
  return writePlan(editor.db, parsed, expectedVersion as number, editor.name);
}

export async function deleteUploadedMap(id: unknown) {
  const editor = await getEditorContext(MAPS_PATH, "maps");
  if (!editor || !isPlanId(id)) return false;
  await deleteCustomMap(editor.db, id);
  return true;
}

export async function deleteMapPlan(id: unknown) {
  const editor = await getEditorContext(MAPS_PATH, "maps");
  if (!editor || !isPlanId(id)) return false;
  await deletePlan(editor.db, id);
  return true;
}
