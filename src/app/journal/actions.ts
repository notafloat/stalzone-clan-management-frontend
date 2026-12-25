"use server";

import { eq } from "drizzle-orm";
import { clanEvents } from "@/lib/db/schema";
import { MAX_NOTE_LENGTH } from "@/lib/members/members";
import { getEditorContext } from "@/lib/members/roster";

/** Callable by anyone who can reach the site, so the access is checked here, live. */
export async function saveEventNote(
  eventId: number,
  note: string,
): Promise<boolean> {
  const editor = await getEditorContext("/journal", "notes");
  if (!editor) return false;
  if (!Number.isSafeInteger(eventId) || typeof note !== "string") return false;

  const saved = await editor.db
    .update(clanEvents)
    .set({
      note: note.trim().slice(0, MAX_NOTE_LENGTH) || null,
      noteUpdatedBy: editor.name,
      noteUpdatedAt: new Date(),
    })
    .where(eq(clanEvents.id, eventId))
    .returning({ id: clanEvents.id });
  return saved.length > 0;
}
