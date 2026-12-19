// Shared with client components: must not import server-only modules.
import { bonusValue } from "./artefact-bonuses";
import { rowAtPercent } from "./artefact-quality";
import { readNumbers, type Numbers } from "./combat";
import { numberOf } from "./compare";
import type { ItemStats } from "./item-stats";
import {
  PROPERTIES,
  roundTotal,
  type PropertyId,
  type Totals,
} from "./properties";

/** What a container gives by itself, as `parseItemStats` titles it. */
const OWN_TITLE = "Без артефактов";

/** What builds up inside isn't changed by a container's effectiveness. */
const ACCUMULATED = [
  "Радиация",
  "Температура",
  "Биологическое заражение",
  "Пси-излучение",
  "Холод",
  "Кровотечение",
  "Горение",
];

/** What its inner protection holds back, once the artefacts' good and bad are added up. */
const PROTECTED = [
  "Радиация",
  "Температура",
  "Биологическое заражение",
  "Пси-излучение",
];

export const capacityOf = (container: ItemStats) =>
  readNumbers(container)["Вместимость"] ?? 0;

/** In percent. */
export const effectivenessOf = (container: ItemStats) =>
  readNumbers(container)["Эффективность"] ?? 100;

/** In percent, how much of some of what its artefacts build up stays inside. */
const innerProtectionOf = (container: ItemStats) =>
  Math.min(100, readNumbers(container)["Внутренняя защита"] ?? 0);

export type InContainer = {
  itemId: string;
  stats: ItemStats;
  level: number;
  /** Quality, of the nominal value. */
  percent: number;
  /** Only the additional properties it already has. */
  bonuses: PropertyId[];
};

/** What a container and its artefacts add up to. */
export function containerNumbers(
  container: ItemStats,
  artefacts: InContainer[],
): Numbers {
  const sum: Numbers = {};
  const add = (label: string, value: number) => {
    sum[label] = (sum[label] ?? 0) + value;
  };
  const effectiveness = effectivenessOf(container) / 100;
  const addFromArtefact = (label: string, value: number | null) => {
    if (value === null) return;
    add(label, ACCUMULATED.includes(label) ? value : value * effectiveness);
  };
  for (const { itemId, stats, level, percent, bonuses } of artefacts) {
    for (const row of stats.sections.flatMap(({ rows }) => rows)) {
      // The rest is its weight, charge and the like.
      if (!row.range) continue;
      addFromArtefact(row.label, numberOf(rowAtPercent(row, percent).value));
    }
    for (const { id, label } of PROPERTIES) {
      if (!bonuses.includes(id)) continue;
      addFromArtefact(label, bonusValue(itemId, id, { level, percent }));
    }
  }
  const leaking = 1 - innerProtectionOf(container) / 100;
  for (const label of PROTECTED) {
    if (sum[label] > 0) sum[label] *= leaking;
  }
  // The container's own characteristics are already final.
  for (const { title, rows } of container.sections) {
    if (title !== OWN_TITLE) continue;
    for (const { label, value } of rows) add(label, numberOf(value) ?? 0);
  }
  return sum;
}

/** The other way round from `totalsToNumbers`, without what adds up to nothing. */
export const numbersToTotals = (numbers: Numbers): Totals =>
  Object.fromEntries(
    PROPERTIES.flatMap(({ id, label }) => {
      const value = numbers[label] ?? 0;
      return roundTotal(value) === 0 ? [] : [[id, value]];
    }),
  );
