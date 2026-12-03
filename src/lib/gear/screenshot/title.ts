import { foldText } from "@/lib/fold";
import { MAX_GEAR_LEVEL } from "../gear";

/** What a digit can be mistaken for. */
const DIGIT_LOOKALIKES: Record<string, string> = {
  O: "0",
  o: "0",
  О: "0",
  о: "0",
  I: "1",
  l: "1",
  Z: "2",
  z: "2",
  З: "3",
  з: "3",
  Ч: "4",
  ч: "4",
  S: "5",
  s: "5",
  б: "6",
  Б: "6",
  B: "8",
  В: "8",
  g: "9",
  q: "9",
};

const LEVEL = `\\+\\s*([0-9${Object.keys(DIGIT_LOOKALIKES).join("")}]{1,2})\\W*$`;
/** The "|" can be read as a bracket, or as a letter standing alone. Glued to the name these belong to it: "L85A1". */
const SUFFIXES = [
  new RegExp(`^(.*?)\\s*[|[\\]]\\s*${LEVEL}`),
  new RegExp(`^(.*?)\\s+[Il1!/\\\\]\\s*${LEVEL}`),
  new RegExp(`^(.*?)\\s*${LEVEL}`),
];

/** One reading of a title such as "«Погоня» | +15". */
export type TitleReading = {
  name: string;
  /** The name as foldText() makes it. */
  key: string;
  /** 0 if there is no "+N", null if it couldn't be read. */
  level: number | null;
  hasSuffix: boolean;
  /** The game ends a title that is too long with "..". */
  isCut: boolean;
};

function readTitle(
  text: string,
  level: number | null,
  hasSuffix: boolean,
): TitleReading {
  const name = text.trim();
  return {
    name,
    key: foldText(name),
    level,
    hasSuffix,
    isCut: /(\.\s?\.|…)$/.test(name),
  };
}

export function parseTitle(text: string): TitleReading {
  const clean = text
    .replace(/¦/g, "|")
    .replace(/\$/g, "S")
    .replace(/\s+/g, " ")
    .trim();
  for (const pattern of SUFFIXES) {
    const suffix = clean.match(pattern);
    if (!suffix) continue;
    const level = Number(
      [...suffix[2]].map((char) => DIGIT_LOOKALIKES[char] ?? char).join(""),
    );
    const isReal = level >= 1 && level <= MAX_GEAR_LEVEL;
    return readTitle(suffix[1], isReal ? level : null, true);
  }
  const divider = clean.lastIndexOf("|");
  return divider > 0
    ? readTitle(clean.slice(0, divider), null, true)
    : readTitle(clean, 0, false);
}
