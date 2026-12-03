import { WHITE } from "./inspection";
import type { Line } from "./lines";
import {
  brightInk,
  colorInk,
  heightOf,
  toPicture,
  type Pixels,
} from "./pixels";
import type { Languages, Recognise } from "./recognise";
import { parseTitle, type TitleReading } from "./title";
import { hasTwoDigits, readingBox, type Title } from "./titles";

/** A way to prepare a line. It's enlarged until its letters are that many pixels high. */
export type Pass = { ink: "color" | "whole"; height: number };

export const SLOT_PASSES: Pass[] = [
  { ink: "color", height: 36 },
  { ink: "whole", height: 48 },
  { ink: "color", height: 48 },
  { ink: "whole", height: 36 },
];
/** On a card's plain background the second kind of ink is at least as good, and much better after JPEG. */
export const CARD_PASSES = [
  SLOT_PASSES[1],
  SLOT_PASSES[0],
  SLOT_PASSES[3],
  SLOT_PASSES[2],
];
/** White text has no colour to tell it from its background, only brightness. */
const WHITE_LEVELS: Record<Pass["ink"], [number, number]> = {
  color: [60, 235],
  whole: [110, 215],
};
const GAMMA = 0.8;

export type LineReader = {
  readLine: (
    line: Line,
    pass: Pass,
    languages?: Languages,
    title?: Title,
  ) => Promise<string>;
  /** A title or the name of an artefact, which may go on in more lines. */
  readName: (
    lines: Line[],
    pass: Pass,
    languages?: Languages,
    title?: Title,
  ) => Promise<TitleReading>;
};

export function createLineReader(
  image: Pixels,
  recognise: Recognise,
): LineReader {
  const readLine: LineReader["readLine"] = (
    line,
    { ink, height },
    languages = "rus+eng",
    title,
  ) => {
    const box = readingBox(image, line, title);
    const prepared =
      line.hue === WHITE
        ? brightInk(image, box, WHITE_LEVELS[ink])
        : colorInk(image, box, line.color, ink);
    const scale = height / heightOf(line);
    return recognise(toPicture(prepared, scale, GAMMA), languages);
  };

  const readName: LineReader["readName"] = async (
    lines,
    pass,
    languages,
    title,
  ) => {
    const texts: string[] = [];
    for (const line of lines) {
      texts.push(await readLine(line, pass, languages, title));
    }
    const reading = parseTitle(texts.join(" "));
    const { level } = reading;
    const lostDigit =
      level && level < 10 && hasTwoDigits(lines[lines.length - 1]);
    return lostDigit ? { ...reading, level: null } : reading;
  };

  return { readLine, readName };
}

/** Up to this distance from a name a reading is as good as exact. */
export const EXACT = 0.35;

export const withSuffix = (readings: TitleReading[]) =>
  readings.filter(({ hasSuffix }) => hasSuffix);
