import type { AuctionItem } from "../auction/auction";
import { rankOrder } from "./gear";
import type { ItemStats, StatRow } from "./item-stats";

export const MAX_COMPARED = 4;

/** Groups whose classes all have the same characteristics. Elsewhere only a class does. */
const WHOLE_GROUPS: Record<string, string> = {
  armor: "armor",
  artefact: "artefact",
  backpacks: "containers",
  containers: "containers",
  weapon: "weapon",
};
/** In such a group, but nothing like the rest of it. */
const OWN_KINDS = ["armor/device", "weapon/melee"];

const kindOf = (category: string) =>
  OWN_KINDS.includes(category)
    ? category
    : (WHOLE_GROUPS[category.split("/")[0]] ?? category);

/** Whether comparing their characteristics makes sense. */
export const isComparable = (
  a: Pick<AuctionItem, "category">,
  b: Pick<AuctionItem, "category">,
) => kindOf(a.category) === kindOf(b.category);

/** Skins, keys and the like have nothing but a weight. */
export const hasComparison = ({ category }: AuctionItem) =>
  !["misc", "other"].includes(category.split("/")[0]);

export const compareHref = (ids: string[]) =>
  `/items/compare?ids=${ids.join(",")}`;

/** The same class first, then the nearest rank. */
export function sortBySimilarity(item: AuctionItem, others: AuctionItem[]) {
  const distance = (other: AuctionItem) =>
    Math.abs(rankOrder(other.rank) - rankOrder(item.rank));
  return [...others].sort(
    (a, b) =>
      Number(a.category !== item.category) -
        Number(b.category !== item.category) ||
      distance(a) - distance(b) ||
      a.name.localeCompare(b.name, "ru"),
  );
}

export type Direction = "higher" | "lower";

/** Characteristics without a colour in the game, of which less is better. */
const LOWER_IS_BETTER =
  /^(Вес|Перезарядка|(Тактическая|Полная) перезарядка|Дозарядка одного патрона|Разброс( от бедра)?|(Вертикальная|Горизонтальная) отдача|Нарастание отдачи|Доставание|Убирание|Экипировка|Прицеливание|Множ\. (отдачи|разброса|покачивания|расхода) .+|Отравление|Время использования|Потреб\. энергии)$/;
/** And those of which more is. The rest, such as the type of ammunition, have no better side. */
const HIGHER_IS_BETTER =
  /^(Урон( .+)?|Минимальный урон|Объем магазина|Размер магазина|Доп\. размер магазина|Максимальная дистанция|(Начало|Конец) падения урона|Скорострельность( очереди)?|Лимит перегрева|Пулестойкость|Защита от .+|Электрозащита|Химзащита|Внутренняя защита|Эффективность|Вместимость|Пробиваемость|Бронебойность|Пробитие пластин|Шанс глубокого ранения|Скорость ударов|Досягаемость|Останавливающее действие|Радиус( (поражения|действия|сканирования))?|(Активная|Пассивная) дальность|Угол сканирования|Время действия|Мгновенное лечение|Скорость в прицеливании|Скорость передвижения|Стабилизация|Число поражающих эл-тов)$/;
/** How much a container lets build up inside. */
const LIMITS_TITLE = "Предел накопления";

const SECONDS: Record<string, number> = { ч: 3600, мин: 60, с: 1 };

/** The middle of a range. Null for what isn't a number, such as "Любые". */
export function numberOf(value: string) {
  const text = value.replace(/(\d)\s(?=\d{3}(?!\d))/g, "$1").replace(/,/g, ".");
  const times = [...text.matchAll(/(\d+(?:\.\d+)?) (ч|мин|с)(?![а-я])/g)];
  if (times.length > 0 && !text.startsWith("[")) {
    return times.reduce(
      (sum, [, amount, unit]) => sum + Number(amount) * SECONDS[unit],
      0,
    );
  }
  const numbers = text.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  return text.startsWith("[") && numbers.length === 2
    ? (numbers[0] + numbers[1]) / 2
    : (numbers[0] ?? null);
}

/** Green with a plus or red with a minus: the more the better. */
function directionOf(title: string, rows: StatRow[]): Direction | null {
  const directions = new Set(
    rows.flatMap(({ value, tone }): Direction[] => {
      const number = numberOf(value);
      if (!number || (tone !== "good" && tone !== "bad")) return [];
      return [(tone === "good") === number > 0 ? "higher" : "lower"];
    }),
  );
  if (directions.size > 0) {
    return directions.size === 1 ? [...directions][0] : null;
  }
  const { label } = rows[0];
  if (title === LIMITS_TITLE || HIGHER_IS_BETTER.test(label)) return "higher";
  return LOWER_IS_BETTER.test(label) ? "lower" : null;
}

export type Place = "best" | "middle" | "worst";

export type ComparedRow = {
  label: string;
  /** By item, in their order. Null where an item has no such characteristic. */
  values: (string | null)[];
  /** How each compares. All null if they are the same, or none is better. */
  places: (Place | null)[];
  isSame: boolean;
};
export type ComparedSection = { title: string; rows: ComparedRow[] };

/** Null for an item whose characteristics couldn't be had. */
type Cells = (StatRow | null)[];

function findPlaces(
  title: string,
  cells: Cells,
  isKnown: boolean[],
): (Place | null)[] {
  const none = cells.map(() => null);
  const present = cells.filter((cell) => cell !== null);
  const direction = directionOf(title, present);
  if (!direction) return none;
  // What changes a character or a weapon changes it by nothing where it isn't there.
  const isEffect = present.some(({ tone }) => tone);
  const numbers = cells.map((cell, i) =>
    cell ? numberOf(cell.value) : isEffect && isKnown[i] ? 0 : null,
  );
  return placesOf(numbers, direction);
}

/** All null if they are the same. A number that isn't known has no place. */
export function placesOf(
  numbers: (number | null)[],
  direction: Direction,
): (Place | null)[] {
  const known = numbers.filter((number) => number !== null);
  if (new Set(known).size < 2) return numbers.map(() => null);
  const [low, high] = [Math.min(...known), Math.max(...known)];
  const [best, worst] = direction === "higher" ? [high, low] : [low, high];
  return numbers.map((number) => {
    if (number === null) return null;
    return number === best ? "best" : number === worst ? "worst" : "middle";
  });
}

/** A row as the others have it, so that the same characteristic gets one line. */
function normalize({ label, value, ...row }: StatRow): StatRow {
  // "Перегрев через 51 выстрелов непрерывной стрельбы" is the same limit in words.
  const [, shots] = label.match(/^Перегрев через (\d+) /) ?? [];
  if (shots) return { label: "Лимит перегрева", value: shots };
  return {
    ...row,
    // The full list's names for the damage multipliers.
    label: label.replace(/^Множ\. урона (?=в |по )/, "Урон "),
    // Other lines without a value are just there. Multipliers come with either alphabet's "x".
    value: value ? value.replace(/^х(?=\d)/, "x") : "есть",
  };
}

/** Lines up the characteristics of several items. Null is one that couldn't be loaded. */
export function compareStats(
  items: (ItemStats | null)[],
  { withDetails }: { withDetails: boolean },
): ComparedSection[] {
  const sections: {
    title: string;
    rows: { label: string; cells: Cells }[];
  }[] = [];

  function add(i: number, title: string, rows: StatRow[]) {
    let section = sections.find((other) => other.title === title);
    if (!section) {
      section = { title, rows: [] };
      sections.push(section);
    }
    // A characteristic only this item has goes after the one before it on its own card.
    let at = section.rows.findLastIndex(({ cells }) => cells[i] !== null);
    for (const row of rows) {
      const found = section.rows.findIndex(({ label }) => label === row.label);
      if (found >= 0) {
        section.rows[found].cells[i] ??= row;
        at = found;
      } else {
        at++;
        const cells: Cells = items.map(() => null);
        cells[i] = row;
        section.rows.splice(at, 0, { label: row.label, cells });
      }
    }
  }

  items.forEach((stats, i) =>
    stats?.sections.forEach(({ title, rows }) =>
      add(i, title, rows.map(normalize)),
    ),
  );
  // The card only has some characteristics where they are unusual: the rest are in the full list.
  const shown = new Map(
    sections.flatMap(({ rows }) => rows.map((row) => [row.label, row])),
  );
  items.forEach((stats, i) =>
    stats?.details.forEach(({ title, rows }) => {
      const others = rows.map(normalize).filter((row) => {
        const known = shown.get(row.label);
        if (known) known.cells[i] ??= row;
        return !known;
      });
      if (withDetails) add(i, title, others);
    }),
  );

  const isKnown = items.map((stats) => stats !== null);
  return sections
    .filter(({ rows }) => rows.length > 0)
    .map(({ title, rows }) => ({
      title,
      rows: rows.map(({ label, cells }) => {
        const values = cells.map((cell) => cell?.value ?? null);
        return {
          label,
          values,
          places: findPlaces(title, cells, isKnown),
          isSame: new Set(values.filter((_, i) => isKnown[i])).size === 1,
        };
      }),
    }));
}
