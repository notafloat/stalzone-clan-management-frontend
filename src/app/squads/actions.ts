"use server";

import { getDb } from "@/lib/db/client";
import { getEditorContext } from "@/lib/members/roster";
import { parseLineup } from "@/lib/squads/lineup";
import { writeLineup } from "@/lib/squads/store";

export type SaveLineupResult =
  | { status: "saved"; version: number }
  | { status: "conflict" | "forbidden" | "invalid" | "unavailable" };

/** Callable by anyone who can reach the site, so access and data are both checked here. */
export async function saveLineup(
  data: unknown,
  expectedVersion: number,
): Promise<SaveLineupResult> {
  if (!getDb()) return { status: "unavailable" };
  const editor = await getEditorContext("/squads", "squads");
  if (!editor) return { status: "forbidden" };

  const lineup = parseLineup(data);
  if (!lineup || !Number.isSafeInteger(expectedVersion)) {
    return { status: "invalid" };
  }

  const version = await writeLineup(
    editor.db,
    lineup,
    expectedVersion,
    editor.name,
  );
  return version === null
    ? { status: "conflict" }
    : { status: "saved", version };
}
