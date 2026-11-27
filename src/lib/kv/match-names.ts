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

/**
 * Finds which of `names` appear in text read from a screenshot. A name can be split across
 * words by the reader, so runs of up to three neighbouring words are tried too.
 */
export function findNames(lines: string[], names: string[]) {
  const targets = names.map((name) => ({ name, folded: fold(name) }));
  const found = new Map<string, { read: string; mistakes: number }>();

  for (const line of lines) {
    const words = line.split(/\s+/).filter(Boolean);
    const pieces = new Set<string>();
    for (let start = 0; start < words.length; start++) {
      const end = Math.min(words.length, start + MAX_WORDS_PER_NAME);
      for (let stop = start + 1; stop <= end; stop++) {
        pieces.add(words.slice(start, stop).join(""));
      }
    }

    for (const { name, folded } of targets) {
      if (!folded) continue;
      for (const piece of pieces) {
        const read = fold(piece);
        if (read.length < 2 || Math.abs(read.length - folded.length) > 2) {
          continue;
        }
        const mistakes = editDistance(read, folded);
        const best = found.get(name);
        if (
          mistakes <= allowedMistakes(folded.length) &&
          (!best || mistakes < best.mistakes)
        ) {
          found.set(name, { read: piece, mistakes });
        }
      }
    }
  }
  return found;
}
