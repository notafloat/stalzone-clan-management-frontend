"use server";

import { isSaveId, parseSave } from "@/lib/map3d/saves";
import { addSave, deleteSave, updateSave } from "@/lib/map3d/saves-store";
import { getEditorContext } from "@/lib/members/roster";

const PATH = "/maps/3d";

/** These are callable by anyone who can reach the site, so each one checks the access live. */
export async function createMapSave(save: unknown) {
  const editor = await getEditorContext(PATH, "maps");
  const parsed = editor && parseSave(save);
  return parsed ? addSave(editor.db, parsed, editor.name) : null;
}

export async function changeMapSave(
  id: unknown,
  save: unknown,
  expectedVersion: unknown,
) {
  const editor = await getEditorContext(PATH, "maps");
  const parsed = editor && parseSave(save);
  if (!parsed || !isSaveId(id) || !Number.isInteger(expectedVersion)) {
    return null;
  }
  return updateSave(
    editor.db,
    id,
    parsed,
    expectedVersion as number,
    editor.name,
  );
}

export async function removeMapSave(id: unknown) {
  const editor = await getEditorContext(PATH, "maps");
  if (!editor || !isSaveId(id)) return false;
  await deleteSave(editor.db, id);
  return true;
}
