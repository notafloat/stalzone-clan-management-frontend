import type { CatalogItem } from "../gear";
import type { Picture, Pixels } from "./pixels";
import { createVocabulary, readGear, type ReadScreenshot } from "./read-gear";
import type { Languages } from "./recognise";

export type GearReader = {
  read: (file: Blob) => Promise<ReadScreenshot>;
  close: () => Promise<void>;
};

async function loadPixels(file: Blob): Promise<Pixels> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.drawImage(bitmap, 0, 0);
    return context.getImageData(0, 0, canvas.width, canvas.height);
  } finally {
    bitmap.close();
  }
}

function toCanvas({ grey, width, height }: Picture) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  const output = context.createImageData(width, height);
  grey.forEach((value, i) => {
    output.data.set([value, value, value, 255], i * 4);
  });
  context.putImageData(output, 0, 0);
  return canvas;
}

/**
 * Reads screenshots in the browser. Downloads the text recognition with its Russian and
 * English data on first use; the browser keeps it afterwards.
 */
export async function openGearReader(
  catalog: CatalogItem[],
  names: string[],
): Promise<GearReader> {
  const { createWorker, PSM } = await import("tesseract.js");
  const vocabulary = createVocabulary(catalog, names);
  const worker = await createWorker(["rus", "eng"]);
  let current: Languages | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  async function recognise(picture: Picture, languages: Languages) {
    if (current !== languages) {
      if (current) await worker.reinitialize(languages);
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_LINE,
        user_defined_dpi: "300",
      });
      current = languages;
    }
    const { data } = await worker.recognize(toCanvas(picture));
    return data.text;
  }

  const readNext = async (file: Blob) =>
    readGear(await loadPixels(file), recognise, vocabulary);

  return {
    // One after the other, because they share the language that is loaded.
    read(file) {
      const result = queue.then(() => readNext(file));
      queue = result.catch(() => {});
      return result;
    },
    async close() {
      await worker.terminate();
    },
  };
}
