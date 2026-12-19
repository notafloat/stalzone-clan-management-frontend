// Shared with client components: must not import server-only modules.

/** "lower" means that less is better, such as radiation. */
type Property = {
  /** The end of the property's key in EXBO's item database. */
  id: string;
  label: string;
  unit?: "%";
  better?: "lower";
};

const define = <const T extends readonly Property[]>(
  properties: T,
): readonly (Property & { id: T[number]["id"] })[] => properties;

/** What armour, artefacts and containers change about a player, in the order of the game. */
export const PROPERTIES = define([
  { id: "health_bonus", label: "Живучесть", unit: "%" },
  { id: "stamina_bonus", label: "Выносливость", unit: "%" },
  { id: "speed_modifier", label: "Скорость передвижения", unit: "%" },
  { id: "sprint_speed_modifier", label: "Скорость бега", unit: "%" },
  { id: "max_weight_bonus", label: "Переносимый вес" },
  { id: "regeneration_bonus", label: "Регенерация здоровья", unit: "%" },
  { id: "artefakt_heal", label: "Периодическое лечение", unit: "%" },
  {
    id: "stamina_regeneration_bonus",
    label: "Восстановление выносливости",
    unit: "%",
  },
  { id: "heal_efficiency", label: "Эффективность лечения", unit: "%" },
  { id: "stopping_protection", label: "Стойкость", unit: "%" },
  { id: "fall_protection", label: "Снижение урона от падения", unit: "%" },
  { id: "recoil_bonus", label: "Отдача", unit: "%", better: "lower" },
  { id: "wiggle_bonus", label: "Покачивание", unit: "%", better: "lower" },
  { id: "bullet_dmg_factor", label: "Пулестойкость" },
  { id: "tear_dmg_factor", label: "Защита от разрыва" },
  { id: "explosion_dmg_factor", label: "Защита от взрыва" },
  { id: "electra_dmg_factor", label: "Электрозащита" },
  { id: "burn_dmg_factor", label: "Защита от огня" },
  { id: "chemical_burn_dmg_factor", label: "Химзащита" },
  { id: "radiation_protection", label: "Защита от радиации" },
  { id: "thermal_protection", label: "Защита от температуры" },
  { id: "biological_protection", label: "Защита от биозаражения" },
  { id: "psycho_protection", label: "Защита от пси-излучения" },
  { id: "frost_protection", label: "Защита от холода" },
  { id: "bleeding_protection", label: "Защита от кровотечения", unit: "%" },
  { id: "radiation_accumulation", label: "Радиация", better: "lower" },
  { id: "thermal_accumulation", label: "Температура", better: "lower" },
  {
    id: "biological_accumulation",
    label: "Биологическое заражение",
    better: "lower",
  },
  { id: "psycho_accumulation", label: "Пси-излучение", better: "lower" },
  { id: "bleeding_accumulation", label: "Кровотечение", better: "lower" },
  { id: "frost_accumulation", label: "Холод", better: "lower" },
  { id: "combustion_accumulation", label: "Горение", better: "lower" },
  {
    id: "reaction_to_electroshock",
    label: "Реакция на электричество",
    unit: "%",
  },
  { id: "reaction_to_burn", label: "Реакция на ожог", unit: "%" },
  {
    id: "reaction_to_chemical_burn",
    label: "Реакция на хим. ожог",
    unit: "%",
  },
  { id: "reaction_to_tear", label: "Реакция на разрыв", unit: "%" },
]);

export type PropertyId = (typeof PROPERTIES)[number]["id"];

export const isPropertyId = (value: string): value is PropertyId =>
  PROPERTIES.some(({ id }) => id === value);

/**
 * What the game calls "Итоговые характеристики" of a container with its artefacts. They are read
 * from the game, because EXBO's API tells neither an artefact's exact quality nor which of its
 * additional properties it has.
 */
export type Totals = Partial<Record<PropertyId, number>>;

/** Far more than any container gives. */
export const MAX_TOTAL = 999;

export const roundTotal = (value: number) => Math.round(value * 100) / 100;

/** In the order of the game. */
export const listTotals = (totals: Totals) =>
  PROPERTIES.flatMap((property) => {
    const value = totals[property.id];
    return value === undefined ? [] : [{ ...property, value }];
  });

export const withoutTotal = (totals: Totals, removed: PropertyId): Totals =>
  Object.fromEntries(Object.entries(totals).filter(([id]) => id !== removed));

/** What is good for the player is green, as in the game. Full class strings for Tailwind. */
export function totalClassName(value: number, better?: "lower") {
  if (value === 0) return "text-ink";
  return (better === "lower" ? value < 0 : value > 0)
    ? "text-tone-green-52"
    : "text-tone-red-55";
}

export const formatTotal = (value: number, unit = "") =>
  `${value.toLocaleString("ru-RU")}${unit}`;
