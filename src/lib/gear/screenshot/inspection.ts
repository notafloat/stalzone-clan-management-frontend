// The game's screen for looking at one item. Its list is like a card's, but the title is white
// whatever the item's rank is, and stands next to a thin white bar.
import type { Title } from "./titles";
import { heightOf, lightAt, widthOf, type Box, type Pixels } from "./pixels";

/** In place of a position in HUES. */
export const WHITE = 0;

const MIN_BAR_HEIGHT = 12;
const MAX_BAR_HEIGHT = 120;

function isWhite(image: Pixels, x: number, y: number) {
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) return false;
  const { level, chroma } = lightAt(image, x, y);
  return level >= 140 && chroma <= 30;
}

const hasWhite = (image: Pixels, box: Box) => {
  for (let y = box.y0; y < box.y1; y++) {
    for (let x = box.x0; x < box.x1; x++) {
      if (isWhite(image, x, y)) return true;
    }
  }
  return false;
};

/** The bar that starts at a point, if it's solid, narrow and has nothing beside it. */
function barAt(image: Pixels, x: number, y: number): Box | null {
  let y1 = y;
  while (isWhite(image, x, y1) && y1 - y <= MAX_BAR_HEIGHT) y1++;
  const height = y1 - y;
  if (height < MIN_BAR_HEIGHT || height > MAX_BAR_HEIGHT) return null;

  const isSolid = (at: number) => {
    for (let row = y; row < y1; row++) {
      if (!isWhite(image, at, row)) return false;
    }
    return true;
  };
  let x1 = x + 1;
  while (x1 - x <= 0.2 * height && isSolid(x1)) x1++;
  if (x1 - x > 0.2 * height) return null;

  // Smoothing can leave a paler column on either side.
  const room = Math.round(0.25 * height);
  const isFree =
    !hasWhite(image, { x0: x - room, x1: x - 1, y0: y, y1 }) &&
    !hasWhite(image, { x0: x1 + 1, x1: x1 + room, y0: y, y1 });
  return isFree ? { x0: x, x1, y0: y, y1 } : null;
}

/** The text to the right of a bar, as tall as its letters are. */
function textBeside(image: Pixels, bar: Box): Box | null {
  const size = heightOf(bar);
  const text: Box = { x0: image.width, x1: 0, y0: image.height, y1: 0 };
  let last = bar.x1;
  for (let x = bar.x1 + 1; x < image.width && x - last <= size; x++) {
    for (let y = bar.y0; y < bar.y1 + 0.15 * size; y++) {
      if (!isWhite(image, x, y)) continue;
      last = x;
      text.x0 = Math.min(text.x0, x);
      text.x1 = x + 1;
      text.y0 = Math.min(text.y0, y);
      text.y1 = Math.max(text.y1, y + 1);
    }
  }
  // The frames around keys, as in "[Esc] Назад", look like a bar too, but stand close to their text.
  return widthOf(text) >= 3 * size &&
    heightOf(text) >= 0.55 * size &&
    text.x0 - bar.x1 >= 0.3 * size
    ? text
    : null;
}

/** Usually none. The text has to be read to know whether it really is an item. */
export function findWhiteTitles(image: Pixels): Title[] {
  const titles: Title[] = [];
  for (let x = 0; x < image.width; x++) {
    for (let y = 0; y < image.height; y++) {
      if (
        !isWhite(image, x, y) ||
        isWhite(image, x, y - 1) ||
        isWhite(image, x - 1, y)
      ) {
        continue;
      }
      const bar = barAt(image, x, y);
      const text = bar && textBeside(image, bar);
      if (!text) continue;
      titles.push({
        hue: WHITE,
        lines: [{ ...text, hue: WHITE, parts: [], color: [238, 238, 238] }],
        bar,
        underline: null,
      });
    }
  }
  return titles;
}

/** The list under the title has a fixed width, which the bar's height tells. */
export const listWidth = (bar: Box) => 12.5 * heightOf(bar);
