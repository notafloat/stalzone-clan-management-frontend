/** Whether a text is only numbers, dates or times. Those are in the monospace font. */
export const isNumeric = (text: unknown) =>
  typeof text === "number" ||
  (typeof text === "string" &&
    /^[\d\s.,:%–—−]+$/.test(text) &&
    /\d/.test(text));
