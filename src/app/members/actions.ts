"use server";

import { and, eq, isNull } from "drizzle-orm";
import { refresh } from "next/cache";
import { players } from "@/lib/db/schema";
import { MAX_NOTE_LENGTH } from "@/lib/members/members";
import { getEditorContext } from "@/lib/members/roster";
import { writeMemberTags } from "@/lib/members/store";
import { parseTags } from "@/lib/members/tags";

/** These are callable by anyone who can reach the site, so each one checks the access live. */
export async function saveMemberNote(
  name: string,
  note: string,
): Promise<boolean> {
  const editor = await getEditorContext("/members", "notes");
  if (!editor) return false;
  if (typeof name !== "string" || typeof note !== "string") return false;

  const saved = await editor.db
    .update(players)
    .set({
      note: note.trim().slice(0, MAX_NOTE_LENGTH) || null,
      noteUpdatedBy: editor.name,
      noteUpdatedAt: new Date(),
    })
    .where(and(eq(players.name, name), isNull(players.leftAt)))
    .returning({ uuid: players.uuid });
  const isSaved = saved.length > 0;
  if (isSaved) refresh();
  return isSaved;
}

export async function saveMemberTags(
  name: unknown,
  tags: unknown,
): Promise<boolean> {
  const editor = await getEditorContext("/members", "tags");
  const parsed = parseTags(tags);
  if (!editor || !parsed || typeof name !== "string") return false;

  const isSaved = await writeMemberTags(editor.db, name, parsed, editor.name);
  if (isSaved) refresh();
  return isSaved;
}
