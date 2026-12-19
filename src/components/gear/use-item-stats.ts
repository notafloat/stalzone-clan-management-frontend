import { useEffect, useState } from "react";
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

/** What the game's card says about an item, from its path for the stats route. Null until loaded. */
export function useItemStats(path: string) {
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

/**
 * The same for several at once. While an item's new path loads, such as at another level, it keeps
 * what it had; `isCurrent` tells.
 */
export function useItemStatsOf(items: { id: string; path: string }[]) {
  const [known, setKnown] = useState<
    Record<string, { path: string; stats: ItemStats | null }>
  >({});
  const wanted = items.map(({ id, path }) => `${id} ${path}`).join("\n");

  useEffect(() => {
    let isWanted = true;
    for (const line of wanted.split("\n").filter(Boolean)) {
      const [id, path] = line.split(" ");
      const keep = (stats: ItemStats | null) => {
        if (isWanted) setKnown((all) => ({ ...all, [id]: { path, stats } }));
      };
      loadStats(path).then(keep, () => keep(null));
    }
    return () => {
      isWanted = false;
    };
  }, [wanted]);

  return items.map(({ id, path }) => {
    const found = known[id];
    const isCurrent = found?.path === path;
    return {
      stats: found?.stats ?? null,
      isCurrent,
      hasFailed: isCurrent && found.stats === null,
    };
  });
}
