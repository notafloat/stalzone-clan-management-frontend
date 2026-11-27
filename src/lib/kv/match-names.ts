/** Letters that look alike across Cyrillic and Latin, and common misreads, so a wrong guess still matches. */
const LOOKALIKES: Record<string, string> = {
  а: "a",
  в: "b",
  е: "e",
  ё: "e",
  к: "k",
  м: "m",
  н: "h",
  о: "o",
  р: "p",
  с: "c",
  т: "t",
  у: "y",
  х: "x",
  "0": "o",
  "1": "l",
  i: "l",
  "|": "l",
};

/** Lower case, lookalikes folded, and anything that isn't a letter or digit dropped. */
const fold = (text: string) =>
  [...text.toLowerCase()]
    .map((char) => LOOKALIKES[char] ?? char)
    .filter((char) => /[\p{L}\p{N}]/u.test(char))
    .join("");

function editDistance(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j];
      row[j] = Math.min(
        row[j] + 1,
        row[j - 1] + 1,
        diagonal + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      diagonal = above;
    }
  }
  return row[b.length];
}

/** Short names must match exactly: one wrong letter in "Удщ" could be anyone. */
const allowedMistakes = (length: number) =>
  length <= 4 ? 0 : length <= 7 ? 1 : 2;

const MAX_WORDS_PER_NAME = 3;

/** The scoreboard's columns after the nickname, in order. */
export const STAT_COLUMNS = [
  "kills",
  "deaths",
  "assists",
  "treasury",
  "score",
] as const;
export type BattleStats = Record<(typeof STAT_COLUMNS)[number], number>;

/** Anything above these is a misread, such as two numbers read as one. */
export const STAT_LIMITS: BattleStats = {
  kills: 500,
  deaths: 500,
  assists: 500,
  treasury: 10_000_000,
  score: 1_000_000,
};

export type FoundName = {
  read: string;
  mistakes: number;
  /** Each row of numbers that followed the name, one per reading of the screenshot. */
  rows: number[][];
};

/** The plain numbers right after the name, until the first word that isn't one. */
function numbersAfter(words: string[], from: number) {
  const numbers: number[] = [];
  for (const word of words.slice(from)) {
    if (!/^\d+$/.test(word)) break;
    numbers.push(Number(word));
  }
  return numbers;
}

/**
 * Finds which of `names` appear in text read from a screenshot, and the numbers that follow
 * each one. A name can be split across words by the reader, so runs of up to three
 * neighbouring words are tried too.
 */
export function findNames(lines: string[], names: string[]) {
  const targets = names.map((name) => ({ name, folded: fold(name) }));
  const found = new Map<string, FoundName>();

  for (const line of lines) {
    const words = line.split(/\s+/).filter(Boolean);
    const pieces: { text: string; stop: number }[] = [];
    for (let start = 0; start < words.length; start++) {
      const end = Math.min(words.length, start + MAX_WORDS_PER_NAME);
      for (let stop = start + 1; stop <= end; stop++) {
        pieces.push({ text: words.slice(start, stop).join(""), stop });
      }
    }

    for (const { name, folded } of targets) {
      if (!folded) continue;
      let lineBest: { text: string; stop: number; mistakes: number } | null =
        null;
      for (const piece of pieces) {
        const read = fold(piece.text);
        if (read.length < 2 || Math.abs(read.length - folded.length) > 2) {
          continue;
        }
        const mistakes = editDistance(read, folded);
        if (
          mistakes <= allowedMistakes(folded.length) &&
          (!lineBest || mistakes < lineBest.mistakes)
        ) {
          lineBest = { ...piece, mistakes };
        }
      }
      if (!lineBest) continue;

      const entry = found.get(name) ?? {
        read: lineBest.text,
        mistakes: lineBest.mistakes,
        rows: [],
      };
      if (lineBest.mistakes < entry.mistakes) {
        entry.read = lineBest.text;
        entry.mistakes = lineBest.mistakes;
      }
      const numbers = numbersAfter(words, lineBest.stop);
      if (numbers.length >= STAT_COLUMNS.length) {
        entry.rows.push(numbers.slice(0, STAT_COLUMNS.length));
      }
      found.set(name, entry);
    }
  }
  return found;
}

/**
 * The stats that most readings agree on. Null when no reading gave a believable row, so the
 * officer fills them in or leaves them out.
 */
export function pickStats(rows: number[][]): BattleStats | null {
  const counts = new Map<string, { row: number[]; count: number }>();
  for (const row of rows) {
    const isBelievable = STAT_COLUMNS.every(
      (column, i) => row[i] <= STAT_LIMITS[column],
    );
    if (!isBelievable) continue;
    const key = row.join(",");
    const entry = counts.get(key) ?? { row, count: 0 };
    entry.count++;
    counts.set(key, entry);
  }
  const best = [...counts.values()].sort((a, b) => b.count - a.count)[0];
  if (!best) return null;
  return Object.fromEntries(
    STAT_COLUMNS.map((column, i) => [column, best.row[i]]),
  ) as BattleStats;
}
