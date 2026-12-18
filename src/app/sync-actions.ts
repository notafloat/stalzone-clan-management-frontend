"use server";

import { refresh } from "next/cache";
import { getDb } from "@/lib/db/client";
import { getCurrentMembership, refreshRoster } from "@/lib/members/roster";
import { getFreshTrackedAt } from "@/lib/members/store";
import { runTracker } from "@/lib/tracker/tracker";

/** Data this fresh is what the API would say anyway, so pressing again asks it nothing. */
const MIN_INTERVAL_MS = 60 * 1000;

export type SyncResult =
  | { status: "updated"; events: number; failed: number }
  | { status: "fresh" }
  | { status: "failed" };

/** Everyone who presses while a check runs waits for that one. */
let running: Promise<SyncResult> | null = null;

async function check(accessToken: string, clanId: string): Promise<SyncResult> {
  const db = getDb();
  if (!db) return { status: "fresh" };
  const trackedAt = await getFreshTrackedAt(db);
  if (trackedAt && Date.now() - trackedAt.getTime() < MIN_INTERVAL_MS) {
    return { status: "fresh" };
  }
  await refreshRoster(accessToken, clanId).catch((error) =>
    console.error("Could not refresh the roster:", error),
  );
  const { events, failed } = await runTracker(db, { withGear: false });
  return { status: "updated", events, failed };
}

/** Checks the clan in the game's API now instead of waiting for the tracker. */
export async function syncNow(): Promise<SyncResult> {
  // Live, so that only members can make the site call the API.
  const { session, clan } = await getCurrentMembership("/clan", { live: true });
  running ??= check(session.accessToken, clan.info.id)
    .catch((error): SyncResult => {
      console.error("Could not sync with the API:", error);
      return { status: "failed" };
    })
    .finally(() => {
      running = null;
    });
  const result = await running;
  refresh();
  return result;
}
