/**
 * Reads the text of an in-game scoreboard screenshot, in the browser. The nicknames are the
 * brightest text on a grey table, so each image is enlarged and only its brightest pixels are
 * kept, as black on white. Three cut-offs below the brightest level each miss a different
 * name or two; together they found all 14 players on a real screenshot, with no wrong ones.
 */

const SCALE = 2;
/** How far below the brightest level (its 99th percentile) a pixel still counts as text. */
const GAPS = [25, 45, 60];
const BRIGHT_PERCENTILE = 0.99;

export type ReadProgress = { done: number; total: number };

async function loadImage(file: Blob) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function greyLevels(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth * SCALE;
  canvas.height = image.naturalHeight * SCALE;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);

  const grey = new Uint8Array(canvas.width * canvas.height);
  const histogram = new Uint32Array(256);
  for (let i = 0; i < grey.length; i++) {
    const at = i * 4;
    const value = Math.round(
      0.299 * pixels.data[at] +
        0.587 * pixels.data[at + 1] +
        0.114 * pixels.data[at + 2],
    );
    grey[i] = value;
    histogram[value]++;
  }

  let brightest = 255;
  let seen = 0;
  for (let level = 0; level < 256; level++) {
    seen += histogram[level];
    if (seen >= grey.length * BRIGHT_PERCENTILE) {
      brightest = level;
      break;
    }
  }
  return { grey, brightest, width: canvas.width, height: canvas.height };
}

function textOnly(
  { grey, brightest, width, height }: ReturnType<typeof greyLevels>,
  gap: number,
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  const output = context.createImageData(width, height);
  const cutoff = brightest - gap;
  for (let i = 0; i < grey.length; i++) {
    const value = grey[i] >= cutoff ? 0 : 255;
    output.data.set([value, value, value, 255], i * 4);
  }
  context.putImageData(output, 0, 0);
  return canvas;
}

/**
 * Downloads the reader and the Russian and English language data on first use (cached by
 * the browser afterwards), then returns every line of text found in the screenshots.
 */
export async function readScoreboards(
  files: Blob[],
  onProgress: (progress: ReadProgress) => void,
) {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker(["rus", "eng"]);
  const total = files.length * GAPS.length;
  let done = 0;
  onProgress({ done, total });

  const lines: string[] = [];
  try {
    for (const file of files) {
      const levels = greyLevels(await loadImage(file));
      for (const gap of GAPS) {
        const { data } = await worker.recognize(textOnly(levels, gap));
        lines.push(
          ...data.text
            .split("\n")
            .map((line) => line.trim())
            .filter(Boolean),
        );
        onProgress({ done: ++done, total });
      }
    }
  } finally {
    await worker.terminate();
  }
  return lines;
}
