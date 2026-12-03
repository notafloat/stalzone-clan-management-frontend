import { WHITE } from "./inspection";
import { findBar, findDivider, findUnderline, type ThinLine } from "./layout";
import { rowOverlap, type Line } from "./lines";
import {
  boxAround,
  colorInk,
  heightOf,
  padded,
  type Box,
  type Pixels,
} from "./pixels";

export type Title = {
  /** Position in HUES, plus 1, or WHITE. */
  hue: number;
  /** More than one if it wraps, from top to bottom. */
  lines: Line[];
  /** To the left of a card's title. */
  bar: Box | null;
  /** Above a slot's title. */
  underline: ThinLine | null;
};

/** Two texts in one colour: an artefact and its percentage, or a property and its value. */
export type Row = { left: Line; right: Line };

const isInRow = (a: Line, b: Line) =>
  a !== b && a.hue === b.hue && rowOverlap(a, b) >= 0.6;

/** The line under a card's header can run above a row of it, which then isn't a title. */
const isRowStart = (line: Line, underline: ThinLine, lines: Line[]) =>
  lines.some(
    (other) =>
      isInRow(line, other) &&
      other.x0 > line.x1 + 3 * heightOf(line) &&
      other.x1 <= underline.x1 + 2,
  );

/** How far to the right pieces of the title can follow. */
const reachOf = ({ lines: [line], underline }: Title) =>
  underline?.x1 ?? line.x1 + 3 * heightOf(line);

const isSameBar = (a: Box, b: Box) =>
  Math.abs(a.x0 - b.x0) <= 2 && a.y0 < b.y1 && b.y0 < a.y1;

/** Joins titles that stand above each other at one bar. A "| +15" is where a title ends. */
function joinWrapped(titles: Title[]): Title[] {
  const joined: Title[] = [];
  for (const title of titles.toSorted(
    (a, b) => a.lines[0].y0 - b.lines[0].y0,
  )) {
    const above = joined.findLast(
      ({ hue, bar, lines }) =>
        hue === title.hue &&
        bar &&
        title.bar &&
        isSameBar(bar, title.bar) &&
        !findDivider(lines[lines.length - 1]),
    );
    if (above) above.lines.push(...title.lines);
    else joined.push({ ...title, lines: [...title.lines] });
  }
  return joined;
}

/**
 * Titles have a bar or a thin line next to them. `rest` are the lines that aren't part of any.
 * Pieces in one row are one title that fell apart, which JPEG does to pale letters.
 */
export function findTitles(
  image: Pixels,
  lines: Line[],
): { titles: Title[]; rest: Line[] } {
  const titles: Title[] = [];
  const rest: Line[] = [];
  for (const line of lines.toSorted((a, b) => a.x0 - b.x0)) {
    const start = titles.find(
      (title) => isInRow(line, title.lines[0]) && line.x0 < reachOf(title),
    );
    if (start) {
      const [first] = start.lines;
      const parts = [...first.parts, ...line.parts];
      start.lines = [{ ...first, ...boxAround([first, line]), parts }];
      continue;
    }
    const bar = findBar(image, line);
    const underline = bar ? null : findUnderline(image, line);
    if (bar || (underline && !isRowStart(line, underline, lines))) {
      titles.push({ hue: line.hue, lines: [line], bar, underline });
    } else rest.push(line);
  }
  return { titles: joinWrapped(titles), rest };
}

/** Rows of cards that have two texts in one colour. */
export function findRows(lines: Line[]): Row[] {
  const rows = lines.flatMap((left) => {
    const [right] = lines
      .filter(
        (other) =>
          isInRow(left, other) &&
          other.x0 > left.x1 &&
          other.x0 - left.x1 < 25 * heightOf(left),
      )
      .sort((a, b) => a.x0 - b.x0);
    return right ? [{ left, right }] : [];
  });
  const rights = new Set(rows.map(({ right }) => right));
  return rows
    .filter(({ left }) => !rights.has(left))
    .sort((a, b) => a.left.y0 - b.left.y0);
}

/**
 * Letters that touch, as in "40", are too few to be noticed as a line. But a card's values all
 * end at the same place, so the one next to a text can be looked for.
 */
export function findShortValue(
  image: Pixels,
  left: Line,
  end: number,
): Row | null {
  const size = heightOf(left);
  const area = { x0: end - 3 * size, x1: end + 1, y0: left.y0, y1: left.y1 };
  if (area.x0 <= left.x1 || area.x1 > image.width) return null;
  const { ink, width, height } = colorInk(image, area, left.color);
  const value: Box = { x0: width, x1: 0, y0: height, y1: 0 };
  for (let x = width - 1; x >= 0; x--) {
    if (value.x1 && value.x0 - x > 0.4 * size) break;
    for (let y = 0; y < height; y++) {
      if (ink[y * width + x] < 0.4) continue;
      value.x0 = x;
      value.x1 = Math.max(value.x1, x + 1);
      value.y0 = Math.min(value.y0, y);
      value.y1 = Math.max(value.y1, y + 1);
    }
  }
  if (heightOf(value) < 0.6 * size) return null;
  const right = {
    x0: area.x0 + value.x0,
    x1: area.x0 + value.x1,
    y0: area.y0 + value.y0,
    y1: area.y0 + value.y1,
  };
  return { left, right: { ...left, ...right, parts: [] } };
}

/** The title of the card that a row is on: the nearest one above, with its left edge between the bar and the text. */
export const titleAbove = (left: Line, titles: Title[]) =>
  titles
    .filter(
      ({ bar, lines: [first] }) =>
        bar &&
        first.y1 <= left.y0 &&
        left.x0 >= bar.x0 &&
        left.x0 <= first.x0 + heightOf(left),
    )
    .sort((a, b) => b.lines[0].y0 - a.lines[0].y0)
    .at(0);

/** Where paler letters go on to the right of a line: JPEG can wash out the end of a title. */
function paleEnd(image: Pixels, line: Line) {
  const height = heightOf(line);
  const right = {
    x0: line.x1,
    x1: Math.min(image.width, line.x1 + 12 * height),
    y0: line.y0,
    y1: line.y1,
  };
  if (right.x1 <= right.x0) return line.x1;
  const { ink, width, height: rows } = colorInk(image, right, line.color);
  let end = 0;
  for (let x = 0; x < width && x - end <= 1.3 * height; x++) {
    let count = 0;
    for (let y = 0; y < rows; y++) if (ink[y * width + x] >= 0.25) count++;
    if (count >= 2) end = x + 1;
  }
  return line.x1 + end;
}

/**
 * The part of the image to read. The bar or the thin line tells where a title starts even if
 * its first letter is too pale to be noticed.
 */
export function readingBox(image: Pixels, line: Line, title?: Title): Box {
  const margin = Math.max(2, Math.round(0.2 * heightOf(line)));
  const box = padded(line, margin);
  if (title?.bar) {
    const start = title.bar.x1 + Math.round(0.3 * heightOf(line));
    box.x0 = Math.min(box.x0, start);
    if (title.hue !== WHITE) box.x1 = paleEnd(image, line) + margin;
  }
  if (title?.underline) {
    box.x0 = Math.min(box.x0, title.underline.x0 - margin);
    box.x1 = Math.max(box.x1, title.underline.x1 + margin);
  }
  return box;
}

/** "+15" is at least 1.8 times as wide as the "|" before it is tall, "+5" at most 1.4 times. */
export function hasTwoDigits(line: Line) {
  const divider = findDivider(line);
  if (!divider) return false;
  const start = Math.min(
    ...line.parts.filter(({ x0 }) => x0 >= divider.x1).map(({ x0 }) => x0),
  );
  return line.x1 - start >= 1.6 * heightOf(divider);
}
