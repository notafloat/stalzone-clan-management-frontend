import { useEffect, useState } from "react";
import { gearStatsPath, type PlayerGear } from "@/lib/gear/gear";
import type { ItemStats } from "@/lib/gear/item-stats";

const loaded = new Map<string, Promise<ItemStats>>();

function loadStats(path: string) {
  const known = loaded.get(path);
  if (known) return known;
  const stats = fetch(path)
    .then(async (response) => {
      if (!response.ok) throw new Error(`Characteristics: ${response.status}`);
      return (await response.json()) as ItemStats;
    })
    .catch((error) => {
      loaded.delete(path);
      throw error;
    });
  loaded.set(path, stats);
  return stats;
}

/** What the game's card says about an item at its level. Null until loaded. */
export function useItemStats(item: PlayerGear) {
  const path = gearStatsPath(item);
  const [stats, setStats] = useState<ItemStats | null>(null);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    let isWanted = true;
    loadStats(path).then(
      (result) => isWanted && setStats(result),
      () => isWanted && setHasFailed(true),
    );
    return () => {
      isWanted = false;
    };
  }, [path]);

  return { stats, hasFailed };
}
