/** Cyrillic letters that look like Latin ones. */
export const CYRILLIC_LOOKALIKES: Record<string, string> = {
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
};

/**
 * Lower case, lookalikes folded together, and anything that isn't a letter or digit dropped,
 * so that "АК-15" is the same in either alphabet.
 */
export const foldText = (text: string, lookalikes = CYRILLIC_LOOKALIKES) =>
  [...text.toLowerCase()]
    .map((char) => lookalikes[char] ?? char)
    .filter((char) => /[\p{L}\p{N}]/u.test(char))
    .join("");
