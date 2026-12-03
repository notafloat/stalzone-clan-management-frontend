// Where the game puts text. A title stands next to the solid bar of an item's card, or under
// the thin light line of an equipment slot or a large inventory cell. The owner's nickname is
// the first white value on a card, or stands on the line in the inventory's header.
import { listWidth, WHITE } from "./inspection";
import type { Line } from "./lines";
import {
  boxAround,
  colorInk,
  heightOf,
  lightAt,
  median,
  widthOf,
  type Box,
  type Pixels,
  type Rgb,
} from "./pixels";

/** A thin horizontal line at height y. */
export type ThinLine = { x0: number; x1: number; y: number };

/** The bar in the title's colour at the left of a card's header, with its full height. */
export function findBar(image: Pixels, line: Line): Box | null {
  const height = heightOf(line);
  const over = Math.max(1, Math.round(0.15 * height));
  const box = {
    x0: Math.max(0, line.x0 - Math.round(2.6 * height)),
    x1: line.x0,
    y0: Math.max(0, line.y0 - over),
    y1: Math.min(image.height, line.y1 + over),
  };
  if (widthOf(box) < 2) return null;
  const { ink, width: w, height: h } = colorInk(image, box, line.color);
  const isSolid = (x: number) => {
    let full = 0;
    for (let y = 0; y < h; y++) if (ink[y * w + x] >= 0.5) full++;
    return full >= 0.95 * h;
  };

  for (let x = w - 1; x >= 0; x--) {
    if (!isSolid(x)) continue;
    let from = x;
    while (from > 0 && isSolid(from - 1)) from--;
    const width = x - from + 1;
    if (width >= Math.max(2, 0.15 * height) && width <= 0.8 * height) {
      const x0 = box.x0 + from;
      const middle = x0 + (width >> 1);
      const isBarAt = (y: number) =>
        colorInk(
          image,
          { x0: middle, x1: middle + 1, y0: y, y1: y + 1 },
          line.color,
        ).ink[0] >= 0.5;
      let { y0, y1 } = line;
      while (y0 > 0 && isBarAt(y0 - 1)) y0--;
      while (y1 < image.height && isBarAt(y1)) y1++;
      return { x0, x1: box.x0 + x + 1, y0, y1 };
    }
    x = from;
  }
  return null;
}

/** The thin light line through a point, if there is one. `size` is the height of the text near it. */
function thinLineAt(
  image: Pixels,
  x: number,
  y: number,
  size: number,
): ThinLine | null {
  const isLight = (at: number) => {
    const { level, chroma } = lightAt(image, at, y);
    return level >= 70 && chroma <= 45;
  };
  const maxGap = Math.max(1, Math.round(0.15 * size));
  const follow = (step: 1 | -1) => {
    let last = -1;
    let gap = 0;
    for (let at = x; at >= 0 && at < image.width && gap <= maxGap; at += step) {
      if (isLight(at)) {
        last = at;
        gap = 0;
      } else gap++;
    }
    return last;
  };
  const x0 = follow(-1);
  const x1 = follow(1) + 1;
  if (x0 < 0 || x1 <= 0 || x1 - x0 < 4 * size) return null;

  // A drawn line is equally bright everywhere, a row of letters isn't.
  const levels: number[] = [];
  for (let at = x0; at < x1; at++) levels.push(lightAt(image, at, y).level);
  const usual = median([...levels]);
  const even = levels.filter((level) => Math.abs(level - usual) <= 30);
  if (even.length < 0.85 * levels.length) return null;

  // It's thin if most of it is darker a little above and below. Letters may touch it.
  const away = Math.max(2, Math.round(0.22 * size));
  for (const other of [y - away, y + away]) {
    if (other < 0 || other >= image.height) continue;
    let asBright = 0;
    for (let at = x0; at < x1; at++) {
      const { level, chroma } = lightAt(image, at, other);
      if (level >= usual - 12 && chroma <= 45) asBright++;
    }
    if (asBright > 0.45 * (x1 - x0)) return null;
  }
  return { x0, x1, y };
}

/** The line between a slot's class and the title below it. */
export function findUnderline(image: Pixels, line: Line): ThinLine | null {
  const height = heightOf(line);
  const x = Math.min(image.width - 1, line.x0 + Math.round(0.5 * height));
  const top = Math.max(0, line.y0 - Math.round(0.9 * height));
  for (let y = line.y0; y >= top; y--) {
    const found = thinLineAt(image, x, y, height);
    if (found && Math.abs(found.x0 - line.x0) <= 1.5 * height) return found;
  }
  return null;
}

/** A card's right edge, where the coloured line under its header ends. Null if it's covered or cropped. */
export function findCardEnd(
  image: Pixels,
  bar: Box,
  color: Rgb,
): number | null {
  let end = 0;
  for (
    let y = Math.max(0, bar.y1 - 2);
    y <= Math.min(image.height - 1, bar.y1 + 2);
    y++
  ) {
    const row = { x0: bar.x1, x1: image.width, y0: y, y1: y + 1 };
    const { ink } = colorInk(image, row, color);
    for (let x = 0; x < ink.length && x - end <= 4; x++) {
      if (ink[x] >= 0.2) end = Math.max(end, x + 1);
    }
  }
  return end >= 3 * heightOf(bar) ? bar.x1 + end : null;
}

const isGreyText = (image: Pixels, x: number, y: number) => {
  const { level, chroma } = lightAt(image, x, y);
  return level >= 80 && chroma <= 40;
};

/** Rows of grey and white text in a box, from top to bottom. */
function textRows(image: Pixels, box: Box): Box[] {
  const rows: Box[] = [];
  let top = -1;
  for (let y = box.y0; y <= box.y1; y++) {
    let isText = false;
    for (let x = box.x0; y < box.y1 && x < box.x1 && !isText; x++) {
      isText = isGreyText(image, x, y);
    }
    if (isText && top < 0) top = y;
    if (isText || top < 0) continue;
    rows.push({ ...box, y0: top, y1: y });
    top = -1;
  }
  return rows;
}

/** Splits a row of text where it has gaps wider than that. */
function splitRow(image: Pixels, row: Box, gap: number): Box[] {
  const pieces: Box[] = [];
  for (let x = row.x0; x < row.x1; x++) {
    let isText = false;
    for (let y = row.y0; y < row.y1 && !isText; y++) {
      isText = isGreyText(image, x, y);
    }
    if (!isText) continue;
    const last = pieces.at(-1);
    if (last && x - last.x1 <= gap) last.x1 = x + 1;
    else pieces.push({ ...row, x0: x, x1: x + 1 });
  }
  return pieces;
}

const inside = ({ width, height }: Pixels, box: Box): Box => ({
  x0: Math.max(0, box.x0),
  y0: Math.max(0, box.y0),
  x1: Math.min(width, box.x1),
  y1: Math.min(height, box.y1),
});

/** How bright a text's letters are where they aren't blurred. */
function textLevel(image: Pixels, box: Box) {
  const levels: number[] = [];
  for (let y = box.y0; y < box.y1; y++) {
    for (let x = box.x0; x < box.x1; x++) {
      if (isGreyText(image, x, y)) levels.push(lightAt(image, x, y).level);
    }
  }
  return levels.sort((a, b) => b - a)[Math.floor(levels.length * 0.1)];
}

/**
 * The first rows of a card that have a grey label and a white value. One of them is
 * "Владелец" with the nickname: the values around it are as grey as their labels.
 */
export function findCardValues(image: Pixels, title: Line, bar: Box) {
  const isWhite = title.hue === WHITE;
  const end = isWhite
    ? bar.x1 + listWidth(bar)
    : findCardEnd(image, bar, title.color);
  if (!end) return [];
  const width = end - bar.x1;
  const rowHeight = 0.035 * width;
  const body = inside(image, {
    x0: isWhite ? bar.x1 : title.x0 - Math.round(0.3 * heightOf(title)),
    x1: bar.x1 + Math.round(0.865 * width),
    y0: bar.y1 + 1,
    y1: bar.y1 + Math.round(0.5 * width),
  });

  return textRows(image, body)
    .filter(
      (row) =>
        heightOf(row) >= 0.45 * rowHeight && heightOf(row) <= 1.8 * rowHeight,
    )
    .flatMap((row) => {
      const pieces = splitRow(image, row, 1.2 * rowHeight);
      if (pieces.length < 2) return [];
      const label = pieces[0];
      const value = boxAround(pieces.slice(1));
      return textLevel(image, value) >= 1.3 * textLevel(image, label)
        ? [{ label, value }]
        : [];
    })
    .slice(0, 4);
}

/**
 * Texts standing on long thin lines. One of them is the inventory's header, with the nickname
 * at the left. "Счет" follows at the right if no card covers it.
 */
export function findLinedTexts(image: Pixels, known: ThinLine[]) {
  const minLength = Math.round(0.06 * image.width);
  const step = Math.max(1, minLength >> 1);
  const lines = [...known];
  const texts: { first: Box; last: Box | null }[] = [];
  for (let y = 2; y < 0.6 * image.height; y++) {
    for (let x = step; x < image.width; x += step) {
      const isKnown = lines.some(
        (line) => Math.abs(line.y - y) <= 3 && line.x0 <= x && line.x1 >= x,
      );
      if (isKnown || lightAt(image, x, y).level < 70) continue;
      const line = thinLineAt(image, x, y, minLength / 32);
      if (!line || line.x1 - line.x0 < minLength) continue;
      lines.push(line);

      const above = inside(image, {
        x0: line.x0,
        x1: line.x1,
        y0: y - Math.round(0.03 * image.width),
        y1: y - 1,
      });
      const row = textRows(image, above).at(-1);
      if (!row || heightOf(row) < 6) continue;
      const pieces = splitRow(image, row, 2 * heightOf(row));
      texts.push({
        first: pieces[0],
        last: pieces.length > 1 ? pieces[pieces.length - 1] : null,
      });
    }
  }
  return texts;
}

/** The "|" between a title and its "+15": thin, as tall as the line, with room on both sides. */
export function findDivider(line: Line): Box | null {
  const height = heightOf(line);
  const parts = [...line.parts].sort((a, b) => a.x0 - b.x0);
  for (let i = parts.length - 2; i >= 1; i--) {
    const part = parts[i];
    const before = Math.max(...parts.slice(0, i).map(({ x1 }) => x1));
    const after = Math.min(...parts.slice(i + 1).map(({ x0 }) => x0));
    if (
      widthOf(part) <= Math.max(2, 0.25 * height) &&
      heightOf(part) >= 0.75 * height &&
      part.x0 - before >= 0.2 * height &&
      after - part.x1 >= 0.15 * height
    ) {
      return part;
    }
  }
  return null;
}
