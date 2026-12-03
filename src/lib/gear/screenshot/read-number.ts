// Reads the numbers at the right of a card. There is no list of names to compare them with,
// but how wide they are tells whether a reading has lost something.
import type { Line } from "./lines";
import { vote } from "./match";
import { heightOf, widthOf } from "./pixels";
import { CARD_PASSES, type LineReader, type Pass } from "./read-line";

/** When the usual readings are divided, one more decides. */
const PASSES: Pass[] = [...CARD_PASSES, { ink: "whole", height: 60 }];

/** In heights of a digit, with the space around it. */
const DIGIT_WIDTH = 0.78;
const COMMA_WIDTH = 0.32;
const MINUS_WIDTH = 0.55;
const PERCENT_WIDTH = 1.1;

export type NumberLine = {
  line: Line;
  /** How high numbers on the card usually are: JPEG's smudges can make a single one higher. */
  size: number;
  isNegative: boolean;
};

/** Where the comma belongs if a reading lost it, though the line has a part for it. */
function findDecimals({ line, size }: NumberLine, hasPercent: boolean) {
  const comma = line.parts.find(
    (part) =>
      heightOf(part) <= 0.5 * size &&
      widthOf(part) <= 0.4 * size &&
      part.y0 >= line.y0 + 0.5 * size,
  );
  if (!comma) return 0;
  const end = line.x1 - (hasPercent ? PERCENT_WIDTH * size : 0);
  return Math.round((end - comma.x1) / (DIGIT_WIDTH * size));
}

/** "-99,43%" becomes 99.43. Null if it isn't a number, or one that takes less or more room. */
export function parseNumber(text: string, number: NumberLine): number | null {
  const match = text
    .replace(/\s/g, "")
    .match(/^\D?(\d{1,4})(?:[.,](\d{1,2}))?(%?)\D{0,2}$/);
  if (!match) return null;
  const [, digits, decimals = "", percent] = match;
  const read = digits + decimals;
  const lost = decimals ? 0 : findDecimals(number, percent !== "");
  const count = lost === 1 || lost === 2 ? lost : decimals.length;
  const whole = read.length - count;
  // Whole numbers are rare, and long ones only ever had their comma lost.
  if (whole < 1 || whole > 3 || (count === 0 && whole > 2)) return null;

  const width =
    read.length * DIGIT_WIDTH +
    (count > 0 ? COMMA_WIDTH : 0) +
    (number.isNegative ? MINUS_WIDTH : 0) +
    (percent ? PERCENT_WIDTH : 0);
  const extra = widthOf(number.line) / number.size - width;
  if (extra > 0.5 || extra < -0.9) return null;
  return Number(`${read.slice(0, whole)}.${read.slice(whole) || 0}`);
}

/** The number without its sign, if at least two readings agree on one up to `max`. */
export async function readNumber(
  readLine: LineReader["readLine"],
  number: NumberLine,
  max: number,
) {
  const values: (number | null)[] = [];
  for (const pass of PASSES) {
    const value = parseNumber(await readLine(number.line, pass), number);
    values.push(value !== null && value <= max ? value : null);
    if (vote(values).isSure) break;
  }
  return vote(values).value;
}
