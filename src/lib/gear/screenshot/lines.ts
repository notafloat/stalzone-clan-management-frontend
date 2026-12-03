// Finds coloured lines of text. The game writes an item's title in the colour of its rank,
// and the names of artefacts in the colour of their grade.
import type { ArtefactGrade } from "../gear";
import {
  boxAround,
  heightOf,
  median,
  widthOf,
  type Box,
  type Pixels,
  type Rgb,
} from "./pixels";

type Hue = {
  grade: ArtefactGrade;
  rank: string;
  /** In degrees. Red goes over 0. */
  from: number;
  to: number;
};

export const HUES: Hue[] = [
  { grade: "red", rank: "RANK_MASTER", from: 335, to: 12 },
  { grade: "yellow", rank: "RANK_LEGEND", from: 30, to: 70 },
  { grade: "green", rank: "RANK_NEWBIE", from: 90, to: 160 },
  { grade: "blue", rank: "RANK_STALKER", from: 215, to: 270 },
  { grade: "magenta", rank: "RANK_VETERAN", from: 285, to: 335 },
];

/** Text is at least this far from grey... */
const MIN_CHROMA = 22;
/** ...and at least this share of the strongest colour nearby, which keeps letters apart from their soft edges. */
const LOCAL_SHARE = 0.38;
const TILE = 16;
/** No letter has a stroke this long: it's the line under a card's header or part of a picture. */
const LONG_RUN = 60;
const MAX_LETTER_HEIGHT = 60;
const MIN_LINE_HEIGHT = 6;
const MIN_LINE_WIDTH = 12;

/** Connected pixels of one hue: a letter, a part of one, or something that isn't text at all. */
type Part = Box & { hue: number; count: number };

export type Line = Box & {
  /** Position in HUES, plus 1. */
  hue: number;
  parts: Part[];
  color: Rgb;
};

type OpenLine = Omit<Line, "color"> & { letterHeight: number };

function hueOf(red: number, green: number, blue: number) {
  const max = Math.max(red, green, blue);
  const chroma = max - Math.min(red, green, blue);
  const sector =
    max === red
      ? ((green - blue) / chroma) % 6
      : max === green
        ? (blue - red) / chroma + 2
        : (red - green) / chroma + 4;
  return (sector * 60 + 360) % 360;
}

const hueIndex = (hue: number) =>
  HUES.findIndex(({ from, to }) =>
    from < to ? hue >= from && hue < to : hue >= from || hue < to,
  );

/** The highest value of each tile and its neighbours. */
function maxAround(values: Uint8Array, across: number, down: number) {
  const result = new Uint8Array(values.length);
  for (let y = 0; y < down; y++) {
    for (let x = 0; x < across; x++) {
      let most = 0;
      for (let ny = Math.max(0, y - 1); ny <= Math.min(down - 1, y + 1); ny++) {
        for (
          let nx = Math.max(0, x - 1);
          nx <= Math.min(across - 1, x + 1);
          nx++
        ) {
          most = Math.max(most, values[ny * across + nx]);
        }
      }
      result[y * across + x] = most;
    }
  }
  return result;
}

/** For every pixel 0, or its position in HUES plus 1 if it can belong to coloured text. */
function hueMap({ data, width, height }: Pixels) {
  const map = new Uint8Array(width * height);
  const chroma = new Uint8Array(width * height);
  const across = Math.ceil(width / TILE);
  const down = Math.ceil(height / TILE);
  const peaks = HUES.map(() => new Uint8Array(across * down));
  const tileOf = (i: number) =>
    Math.floor(i / width / TILE) * across + Math.floor((i % width) / TILE);

  for (let i = 0, at = 0; i < map.length; i++, at += 4) {
    const red = data[at];
    const green = data[at + 1];
    const blue = data[at + 2];
    const value = Math.max(red, green, blue) - Math.min(red, green, blue);
    if (value < MIN_CHROMA) continue;
    const hue = hueIndex(hueOf(red, green, blue));
    if (hue < 0) continue;
    map[i] = hue + 1;
    chroma[i] = value;
    const tile = tileOf(i);
    if (value > peaks[hue][tile]) peaks[hue][tile] = value;
  }

  const around = peaks.map((peak) => maxAround(peak, across, down));
  for (let i = 0; i < map.length; i++) {
    if (map[i] && chroma[i] < LOCAL_SHARE * around[map[i] - 1][tileOf(i)]) {
      map[i] = 0;
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width;) {
      const hue = map[y * width + x];
      let end = x + 1;
      while (end < width && map[y * width + end] === hue) end++;
      if (hue && end - x >= LONG_RUN) {
        map.fill(0, y * width + x, y * width + end);
      }
      x = end;
    }
  }
  return map;
}

function findParts(map: Uint8Array, width: number, height: number) {
  const seen = new Uint8Array(map.length);
  const parts: Part[] = [];
  for (let start = 0; start < map.length; start++) {
    if (!map[start] || seen[start]) continue;
    const hue = map[start];
    const part: Part = { hue, count: 0, x0: width, y0: height, x1: 0, y1: 0 };
    const stack = [start];
    seen[start] = 1;
    while (stack.length > 0) {
      const at = stack.pop()!;
      const x = at % width;
      const y = (at - x) / width;
      part.count++;
      part.x0 = Math.min(part.x0, x);
      part.y0 = Math.min(part.y0, y);
      part.x1 = Math.max(part.x1, x + 1);
      part.y1 = Math.max(part.y1, y + 1);
      for (
        let ny = Math.max(0, y - 1);
        ny <= Math.min(height - 1, y + 1);
        ny++
      ) {
        for (
          let nx = Math.max(0, x - 1);
          nx <= Math.min(width - 1, x + 1);
          nx++
        ) {
          const next = ny * width + nx;
          if (map[next] !== hue || seen[next]) continue;
          seen[next] = 1;
          stack.push(next);
        }
      }
    }
    parts.push(part);
  }
  return parts;
}

const isLetter = (part: Part) =>
  heightOf(part) <= MAX_LETTER_HEIGHT &&
  !(heightOf(part) <= 2 && widthOf(part) > 14);

/** Dots and dashes don't count. */
const letterHeightOf = (parts: Part[]) =>
  median(parts.map(heightOf).filter((height) => height > 5)) ?? 0;

/** Pixels that two boxes share in height, as a part of the lower one. */
export const rowOverlap = (a: Box, b: Box) =>
  (Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)) /
  Math.min(heightOf(a), heightOf(b));

/** Whether the line goes on with this letter, which stands to the right of all its others. */
function continues(line: OpenLine, letter: Part) {
  const height = heightOf(letter);
  const gap = letter.x0 - line.x1;
  return (
    line.hue === letter.hue &&
    rowOverlap(line, letter) >= 0.5 &&
    !(
      height > 5 &&
      line.letterHeight &&
      Math.max(line.letterHeight, height) >
        2.6 * Math.min(line.letterHeight, height)
    ) &&
    gap <= 1.3 * Math.max(line.letterHeight, 8) &&
    gap >= -40
  );
}

/** The bar at the left of a card's title. Partly covered, it can look like a first letter. */
function isBarBefore(first: Part, rest: Part[]) {
  const width = widthOf(first);
  const height = heightOf(first);
  return (
    width >= 2 &&
    height >= 2.5 * width &&
    first.count > 0.55 * width * height &&
    height >= 1.3 * heightOf(boxAround(rest))
  );
}

/** The text's full colour: what is common among its strongest pixels, where letters cover them whole. */
function lineColor(
  { data, width }: Pixels,
  map: Uint8Array,
  line: OpenLine,
): Rgb {
  const pixels: { rgb: Rgb; chroma: number }[] = [];
  for (let y = line.y0; y < line.y1; y++) {
    for (let x = line.x0; x < line.x1; x++) {
      const i = y * width + x;
      if (map[i] !== line.hue) continue;
      const rgb: Rgb = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
      pixels.push({ rgb, chroma: Math.max(...rgb) - Math.min(...rgb) });
    }
  }
  pixels.sort((a, b) => b.chroma - a.chroma);
  const strongest = pixels.slice(0, Math.max(5, Math.floor(pixels.length / 5)));
  const channel = (i: number) => median(strongest.map(({ rgb }) => rgb[i]));
  return [channel(0), channel(1), channel(2)];
}

/** Joins letters of one hue that stand in a row. */
export function findLines(image: Pixels): Line[] {
  const { width, height } = image;
  const map = hueMap(image);
  const letters = findParts(map, width, height)
    .filter(isLetter)
    .sort((a, b) => a.x0 - b.x0);

  const open: OpenLine[] = [];
  for (const letter of letters) {
    let nearest: OpenLine | null = null;
    for (const line of open) {
      if (continues(line, letter) && (!nearest || line.x1 > nearest.x1)) {
        nearest = line;
      }
    }
    if (nearest) {
      nearest.parts.push(letter);
      nearest.letterHeight = letterHeightOf(nearest.parts);
      Object.assign(nearest, boxAround([nearest, letter]));
    } else {
      open.push({
        ...boxAround([letter]),
        hue: letter.hue,
        parts: [letter],
        letterHeight: letterHeightOf([letter]),
      });
    }
  }

  return open.flatMap((line) => {
    const [first, ...rest] = line.parts;
    const text =
      rest.length >= 2 && isBarBefore(first, rest)
        ? { ...line, ...boxAround(rest), parts: rest }
        : line;
    const isReadable =
      heightOf(text) >= MIN_LINE_HEIGHT &&
      widthOf(text) >= MIN_LINE_WIDTH &&
      text.parts.length >= 2;
    return isReadable ? [{ ...text, color: lineColor(image, map, text) }] : [];
  });
}
