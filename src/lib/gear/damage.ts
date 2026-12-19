import { numberOf } from "./compare";
import type { ItemStats } from "./item-stats";

/** How a firearm's damage depends on distance, in metres. */
export type DamageCurve = {
  damage: number;
  /** What is left of it far away. The same if it doesn't fall. */
  minDamage: number;
  /** Full damage up to here. */
  effective: number;
  /** The least damage from here on. */
  fallsUntil: number;
  /** Shots reach no further. */
  max: number;
  /** Whether the database says how it falls. It doesn't for flamethrowers. */
  isFallKnown: boolean;
};

/** Null for what isn't a firearm, or has no damage of its own, such as a grenade launcher. */
export function damageCurve({
  sections,
  details,
}: ItemStats): DamageCurve | null {
  const rows = [...sections, ...details].flatMap(({ rows }) => rows);
  const read = (label: string) => {
    const row = rows.find((row) => row.label === label);
    return row ? numberOf(row.value) : null;
  };
  const damage = read("Урон");
  const max = read("Максимальная дистанция");
  if (!damage || !max) return null;

  const minDamage = read("Минимальный урон");
  const from = read("Начало падения урона");
  const to = read("Конец падения урона");
  const isFallKnown = minDamage !== null && from !== null && to !== null;
  const falls = isFallKnown && minDamage < damage && from < to && from < max;
  return falls
    ? { damage, minDamage, effective: from, fallsUntil: to, max, isFallKnown }
    : {
        damage,
        minDamage: damage,
        effective: max,
        fallsUntil: max,
        max,
        isFallKnown,
      };
}

/** Null beyond the maximum distance. That it falls evenly is an assumption. */
export function damageAt(curve: DamageCurve, distance: number) {
  const { damage, minDamage, effective, fallsUntil, max } = curve;
  if (distance > max) return null;
  if (distance <= effective) return damage;
  if (distance >= fallsUntil) return minDamage;
  const share = (distance - effective) / (fallsUntil - effective);
  return damage - (damage - minDamage) * share;
}
