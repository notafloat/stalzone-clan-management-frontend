"use server";

import { and, eq, isNull } from "drizzle-orm";
import { refresh } from "next/cache";
import { getDb } from "@/lib/db/client";
import { players } from "@/lib/db/schema";
import { isOfficerRank, MAX_NOTE_LENGTH } from "@/lib/members/members";
import { getCurrentMembership, getOfficerContext } from "@/lib/members/roster";
import { writeMemberTags } from "@/lib/members/store";
import { parseTags } from "@/lib/members/tags";

/** Callable by anyone who can reach the site, so the rank is checked here, live. */
export async function saveMemberNote(
  name: string,
  note: string,
): Promise<boolean> {
  const db = getDb();
  if (!db) return false;

  const { clan } = await getCurrentMembership("/members", { live: true });
  if (!isOfficerRank(clan.member.rank)) return false;
  if (typeof name !== "string" || typeof note !== "string") return false;

  const saved = await db
    .update(players)
    .set({
      note: note.trim().slice(0, MAX_NOTE_LENGTH) || null,
      noteUpdatedBy: clan.member.name,
      noteUpdatedAt: new Date(),
    })
    .where(and(eq(players.name, name), isNull(players.leftAt)))
    .returning({ uuid: players.uuid });
  const isSaved = saved.length > 0;
  if (isSaved) refresh();
  return isSaved;
}

/** Only officers and above may change tags, also by calling this directly. */
export async function saveMemberTags(
  name: unknown,
  tags: unknown,
): Promise<boolean> {
  const officer = await getOfficerContext("/members");
  const parsed = parseTags(tags);
  if (!officer || !parsed || typeof name !== "string") return false;

  const isSaved = await writeMemberTags(officer.db, name, parsed, officer.name);
  if (isSaved) refresh();
  return isSaved;
}
