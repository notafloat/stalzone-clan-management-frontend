import type { Picture } from "./pixels";

/** Both alphabets at once suit most titles, but "TDI KRISS" can turn into Cyrillic. */
export type Languages = "rus+eng" | "eng" | "rus";

/** Reads one line of text. */
export type Recognise = (
  picture: Picture,
  languages: Languages,
) => Promise<string>;
