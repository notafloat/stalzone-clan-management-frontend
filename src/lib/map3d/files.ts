import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { MAP3D_DIR } from "@/lib/env";
import {
  isMapFile,
  MAP_VERSION,
  STRUCTURES_VERSION,
  type MapManifest,
  type StructureModels,
} from "./manifest";

// Not a path the build could follow: the files are put there separately.
const pathOf = (file: string) =>
  path.join(/* turbopackIgnore: true */ MAP3D_DIR, file);

const isMissing = (error: unknown) =>
  (error as NodeJS.ErrnoException).code === "ENOENT";

/** Null if there is no such file, or if another version of the script made it. */
async function readList<T extends { version: number }>(
  file: string,
  version: number,
): Promise<T | null> {
  try {
    const list = JSON.parse(await readFile(pathOf(file), "utf8")) as T;
    return list.version === version ? list : null;
  } catch (error) {
    if (!isMissing(error)) console.error("Could not read the 3D map:", error);
    return null;
  }
}

/** Null if the map hasn't been put on this server. */
export async function getMapManifest(): Promise<MapManifest | null> {
  const [manifest, models] = await Promise.all([
    readList<MapManifest>("manifest.json", MAP_VERSION),
    readList<{ version: number; structures: StructureModels }>(
      "structures.json",
      STRUCTURES_VERSION,
    ),
  ]);
  return manifest && { ...manifest, structures: models?.structures };
}

/** Null if there is no such file. */
export async function readMapFile(file: string) {
  if (!isMapFile(file)) return null;
  try {
    return await readFile(pathOf(file));
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}
