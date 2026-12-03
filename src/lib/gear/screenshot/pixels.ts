/** A screenshot's pixels as a canvas returns them: red, green, blue and alpha in turn. */
export type Pixels = {
  data: Uint8ClampedArray;
  width: number;
  height: number;
};

/** x1 and y1 are the first column and row outside it. */
export type Box = { x0: number; y0: number; x1: number; y1: number };

export type Rgb = [number, number, number];

/** How much text there is in each pixel of a box, from 0 to 1. */
type Ink = { ink: Float32Array; width: number; height: number };

/** Black text on white, ready to be read: one byte per pixel. */
export type Picture = {
  grey: Uint8ClampedArray;
  width: number;
  height: number;
};

export const widthOf = ({ x0, x1 }: Box) => x1 - x0;
export const heightOf = ({ y0, y1 }: Box) => y1 - y0;

export const boxAround = (boxes: Box[]): Box => ({
  x0: Math.min(...boxes.map(({ x0 }) => x0)),
  y0: Math.min(...boxes.map(({ y0 }) => y0)),
  x1: Math.max(...boxes.map(({ x1 }) => x1)),
  y1: Math.max(...boxes.map(({ y1 }) => y1)),
});

export const padded = ({ x0, y0, x1, y1 }: Box, by: number): Box => ({
  x0: x0 - by,
  y0: y0 - by,
  x1: x1 + by,
  y1: y1 + by,
});

export const median = (values: number[]) =>
  values.sort((a, b) => a - b)[values.length >> 1];

/** How bright a pixel is, and how far from grey. */
export function lightAt({ data, width }: Pixels, x: number, y: number) {
  const at = (y * width + x) * 4;
  const high = Math.max(data[at], data[at + 1], data[at + 2]);
  const low = Math.min(data[at], data[at + 1], data[at + 2]);
  return { level: high, chroma: high - low };
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** Calls `visit` with the position in the box and in the image's data. Skips what is outside the image. */
function eachPixel(
  { width, height }: Pixels,
  box: Box,
  visit: (index: number, at: number) => void,
) {
  for (let y = Math.max(0, box.y0); y < Math.min(height, box.y1); y++) {
    for (let x = Math.max(0, box.x0); x < Math.min(width, box.x1); x++) {
      visit((y - box.y0) * widthOf(box) + x - box.x0, (y * width + x) * 4);
    }
  }
}

const emptyInk = (box: Box): Ink => ({
  ink: new Float32Array(widthOf(box) * heightOf(box)),
  width: widthOf(box),
  height: heightOf(box),
});

/**
 * Text of one colour. "color" counts only the coloured part, so a grey background gives 0
 * however bright it is: that separates a red title from the item's picture behind it. "whole"
 * counts brightness too. It keeps thin strokes sharp where JPEG washed out the colour, but
 * shows the picture behind.
 */
export function colorInk(
  image: Pixels,
  box: Box,
  color: Rgb,
  kind: "color" | "whole" = "color",
): Ink {
  const { data } = image;
  const result = emptyInk(box);
  const grey = (color[0] + color[1] + color[2]) / 3;
  let base: Rgb = [0, 0, 0];
  let direction: Rgb = [color[0] - grey, color[1] - grey, color[2] - grey];
  if (kind === "whole") {
    const channels: [number[], number[], number[]] = [[], [], []];
    eachPixel(image, box, (_, at) =>
      channels.forEach((values, i) => values.push(data[at + i])),
    );
    base = channels.map(median) as Rgb;
    direction = color.map((value, i) => value - base[i]) as Rgb;
  }
  const [red, green, blue] = direction;
  const full = red * red + green * green + blue * blue;
  eachPixel(image, box, (i, at) => {
    const part =
      (data[at] - base[0]) * red +
      (data[at + 1] - base[1]) * green +
      (data[at + 2] - base[2]) * blue;
    result.ink[i] = clamp(part / full);
  });
  return result;
}

/** Grey and white text. Everything from `high` up counts as full ink, up to `low` as none. */
export function brightInk(
  image: Pixels,
  box: Box,
  [low, high]: [low: number, high: number],
): Ink {
  const { data } = image;
  const result = emptyInk(box);
  eachPixel(image, box, (i, at) => {
    const level = Math.max(data[at], data[at + 1], data[at + 2]);
    result.ink[i] = clamp((level - low) / (high - low));
  });
  return result;
}

const PICTURE_BORDER = 16;

/** Enlarges smoothly and adds a white border, which the text recognition needs. */
export function toPicture(
  { ink, width: w, height: h }: Ink,
  scale: number,
  gamma: number,
): Picture {
  const innerWidth = Math.round(w * scale);
  const innerHeight = Math.round(h * scale);
  const width = innerWidth + 2 * PICTURE_BORDER;
  const height = innerHeight + 2 * PICTURE_BORDER;
  const grey = new Uint8ClampedArray(width * height).fill(255);

  for (let y = 0; y < innerHeight; y++) {
    const fromY = Math.min(h - 1, Math.max(0, (y + 0.5) / scale - 0.5));
    const top = Math.floor(fromY);
    const bottom = Math.min(h - 1, top + 1);
    const down = fromY - top;
    for (let x = 0; x < innerWidth; x++) {
      const fromX = Math.min(w - 1, Math.max(0, (x + 0.5) / scale - 0.5));
      const left = Math.floor(fromX);
      const right = Math.min(w - 1, left + 1);
      const across = fromX - left;
      const above =
        ink[top * w + left] * (1 - across) + ink[top * w + right] * across;
      const below =
        ink[bottom * w + left] * (1 - across) +
        ink[bottom * w + right] * across;
      const value = above * (1 - down) + below * down;
      grey[(y + PICTURE_BORDER) * width + x + PICTURE_BORDER] =
        255 * (1 - value ** gamma);
    }
  }
  return { grey, width, height };
}
