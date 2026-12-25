"use server";

import { refresh } from "next/cache";
import { getDb } from "@/lib/db/client";
import { parseChanges, parseScreenshotGear } from "@/lib/gear/entries";
import {
  addGear,
  getEditablePlayers,
  getGearKinds,
  writeGear,
} from "@/lib/gear/store";
import { getCurrentMembership, getPermissions } from "@/lib/members/roster";

/** Checked live, because the actions below are callable by anyone who can reach the site. */
async function getEditor() {
  const db = getDb();
  if (!db) return null;
  const membership = await getCurrentMembership("/members", { live: true });
  const [editable, kinds] = await Promise.all([
    getEditablePlayers(
      db,
      membership.session,
      await getPermissions(membership),
    ),
    getGearKinds(db),
  ]);
  return {
    db,
    kinds,
    name: membership.clan.member.name,
    mayChange: (playerUuid: unknown): playerUuid is string =>
      editable.some(({ uuid }) => uuid === playerUuid),
  };
}

export async function saveGear(playerUuid: unknown, changes: unknown) {
  const editor = await getEditor();
  if (!editor?.mayChange(playerUuid)) return false;
  const parsed = parseChanges(changes, editor.kinds);
  if (!parsed) return false;

  await writeGear(editor.db, playerUuid, parsed, editor.name);
  refresh();
  return true;
}

/** Only adds items and raises levels, as a screenshot can be older than what is known. */
export async function saveScreenshotGear(gear: unknown) {
  const editor = await getEditor();
  if (!editor) return false;
  const parsed = parseScreenshotGear(gear, editor.kinds);
  if (!parsed?.every(({ playerUuid }) => editor.mayChange(playerUuid))) {
    return false;
  }

  const confirmedAt = new Date();
  for (const { playerUuid, items } of parsed) {
    await addGear(
      editor.db,
      playerUuid,
      items.map((item) => ({ ...item, confirmedAt })),
      "screenshot",
      editor.name,
    );
  }
  refresh();
  return true;
}
