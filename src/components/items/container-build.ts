import type { AuctionItem } from "@/lib/auction/auction";
import { bonusCount, possibleBonuses } from "@/lib/gear/artefact-bonuses";
import { qualityRange } from "@/lib/gear/artefact-quality";
import { ARTEFACT_GRADES } from "@/lib/gear/gear";
import type { PropertyId, Totals } from "@/lib/gear/properties";
import type { ContainerBuild } from "@/lib/gear/saved-builds";
import type { OwnGear } from "./combat-parts";

export type InsertedArtefact = {
  /** The same artefact can be in it several times. Without spaces. */
  key: string;
  item: AuctionItem;
  level: number;
  /** Of the nominal value, as the game shows it. */
  percent: number;
  /** All it can have. It already has the first of them, as many as its level gives. */
  bonuses: PropertyId[];
};

export type Container = {
  item: AuctionItem | null;
  artefacts: InsertedArtefact[];
  /** From the member's gear, used instead of a calculation while there are no artefacts. */
  known: Totals | null;
};

export const NO_CONTAINER: Container = {
  item: null,
  artefacts: [],
  known: null,
};

export const activeBonuses = ({ item, level, bonuses }: InsertedArtefact) =>
  bonuses.slice(0, bonusCount(item.id, level));

const DEFAULT_LEVEL = 15;
const DEFAULT_PERCENT = 100;

export const insertArtefact = (
  item: AuctionItem,
  level = DEFAULT_LEVEL,
  percent = DEFAULT_PERCENT,
): InsertedArtefact => ({
  key: crypto.randomUUID(),
  item,
  level,
  percent,
  bonuses: possibleBonuses(item.id),
});

/**
 * Put together from its artefacts. EXBO's API only tells the grade of each, so the middle of it is
 * taken. Without artefacts, only the totals read from the game are left.
 */
export function containerFromOwn(
  own: OwnGear,
  artefacts: AuctionItem[],
): Container {
  const { id, category, name, rank } = own;
  const inserted = own.artefacts.flatMap(({ itemId, level, grade }) => {
    const item = artefacts.find((artefact) => artefact.id === itemId);
    const { from, to } = qualityRange(
      ARTEFACT_GRADES.findIndex((one) => one.id === grade),
    );
    return item ? [insertArtefact(item, level, (from + to) / 2)] : [];
  });
  const hasTotals = Object.keys(own.totals).length > 0;
  return {
    item: { id, category, name, rank },
    artefacts: inserted,
    known: inserted.length === 0 && hasTotals ? own.totals : null,
  };
}

/** What of it is worth saving. Null if there is no container. */
export const toBuild = ({
  item,
  artefacts,
  known,
}: Container): ContainerBuild | null =>
  item && {
    itemId: item.id,
    artefacts: artefacts.map(({ item, level, percent, bonuses }) => ({
      itemId: item.id,
      level,
      percent,
      bonuses,
    })),
    known,
  };

/** Null if the game no longer has the container. The same build gets the same keys. */
export function fromBuild(
  { itemId, artefacts, known }: ContainerBuild,
  catalog: { containers: AuctionItem[]; artefacts: AuctionItem[] },
): Container | null {
  const item = catalog.containers.find(({ id }) => id === itemId);
  if (!item) return null;
  return {
    item,
    artefacts: artefacts.flatMap(({ itemId, ...artefact }, i) => {
      const found = catalog.artefacts.find(({ id }) => id === itemId);
      return found
        ? [{ ...artefact, key: `saved-${i}-${itemId}`, item: found }]
        : [];
    }),
    known,
  };
}
