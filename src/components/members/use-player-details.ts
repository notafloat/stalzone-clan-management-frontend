import { useEffect, useState } from "react";
import type { GearState } from "@/lib/gear/clan-gear";
import type { GameStats } from "@/lib/members/game-stats";

export type PlayerDetails = {
  stats: GameStats | null;
  gear: GearState | null;
};

/** What becomes of a type on its way through JSON. */
type Json<T> = T extends Date
  ? string
  : T extends object
    ? { [K in keyof T]: Json<T[K]> }
    : T;

async function load(name: string, signal: AbortSignal): Promise<PlayerDetails> {
  const response = await fetch(`/api/members/${encodeURIComponent(name)}`, {
    signal,
  });
  if (!response.ok) throw new Error(`Player: ${response.status}`);
  const { stats, gear } = (await response.json()) as Json<PlayerDetails>;
  return {
    stats,
    gear: gear && {
      ...gear,
      updatedAt: gear.updatedAt === null ? null : new Date(gear.updatedAt),
      gear: gear.gear.map((item) => ({
        ...item,
        confirmedAt: new Date(item.confirmedAt),
      })),
    },
  };
}

/** What isn't in the roster: it loads when the player is opened. */
export function usePlayerDetails(name: string) {
  const [loaded, setLoaded] = useState<{
    name: string;
    details: PlayerDetails | null;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    load(name, controller.signal).then(
      (details) => setLoaded({ name, details }),
      () => {
        if (!controller.signal.aborted) setLoaded({ name, details: null });
      },
    );
    return () => controller.abort();
  }, [name]);

  const isLoading = loaded?.name !== name;
  return { details: isLoading ? null : loaded.details, isLoading };
}
