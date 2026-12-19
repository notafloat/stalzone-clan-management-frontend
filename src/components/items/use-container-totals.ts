import { useItemStatsOf } from "@/components/gear/use-item-stats";
import { totalsToNumbers, type Numbers } from "@/lib/gear/combat";
import { containerNumbers } from "@/lib/gear/container";
import { itemStatsPath } from "@/lib/gear/gear";
import type { ItemStats } from "@/lib/gear/item-stats";
import { activeBonuses, type Container } from "./container-build";

export type ContainerTotal = {
  numbers: Numbers;
  /** The container's own card. Null until it loads. */
  stats: ItemStats | null;
  isCurrent: boolean;
  hasFailed: boolean;
};

function numbersOf(
  { artefacts, known }: Container,
  stats: ItemStats | null,
  cards: (ItemStats | null)[],
): Numbers {
  if (known) return totalsToNumbers(known);
  if (!stats) return {};
  return containerNumbers(
    stats,
    artefacts.flatMap((artefact, i) => {
      const card = cards[i];
      if (!card) return [];
      const { item, level, percent } = artefact;
      const bonuses = activeBonuses(artefact);
      return [{ itemId: item.id, stats: card, level, percent, bonuses }];
    }),
  );
}

/** What each container adds up to. Keys tell them apart and have no spaces. */
export function useContainerTotals(
  containers: { key: string; container: Container }[],
): ContainerTotal[] {
  const groups = containers.map(({ key, container: { item, artefacts } }) => [
    ...(item ? [{ id: `${key}-${item.id}`, path: itemStatsPath(item) }] : []),
    ...artefacts.map((artefact) => ({
      id: `${key}-${artefact.key}`,
      path: itemStatsPath(artefact.item, artefact.level),
    })),
  ]);
  const loaded = useItemStatsOf(groups.flat());

  return containers.map(({ container }, i) => {
    const from = groups.slice(0, i).flat().length;
    const parts = loaded.slice(from, from + groups[i].length);
    const [stats = null, ...cards] = parts.map((part) => part.stats);
    return {
      numbers: numbersOf(container, stats, cards),
      stats,
      isCurrent: parts.every(({ isCurrent }) => isCurrent),
      hasFailed: parts.some(({ hasFailed }) => hasFailed),
    };
  });
}
