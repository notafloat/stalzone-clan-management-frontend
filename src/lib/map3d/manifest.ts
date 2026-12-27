import type { StructureKind, Vec3 } from "./field";

/** The files that `scripts/build-map3d.mjs` makes, and what it says about them. */
export type MapFile = { file: string; bytes: number };

/**
 * What a part looks like, and whom it stops. Players and looks stop at what is solid. Players also
 * stop at glass and grates (`cutout`), looks also at what is `soft`, such as doors, which open, and
 * litter. Nothing stops at leaves.
 */
export type PartKind = "solid" | "cutout" | "glass" | "soft" | "leaves";

export type TilePart = {
  kind: PartKind;
  vertices: number;
  indices: number;
  vertexBytes: number;
  indexBytes: number;
};

export type TileLevel = MapFile & { parts: TilePart[] };

export type TileInfo = {
  name: string;
  isGround?: boolean;
  /** Nobody stands on it. */
  isWater?: boolean;
  /** The positions of its vertices are whole numbers of 1 / `units` metres from here. */
  origin: Vec3;
  units: number;
  min: Vec3;
  max: Vec3;
  full: TileLevel;
  light: TileLevel;
};

/**
 * A model of the game, from `scripts/build-map3d-structures.mjs`. The file has the positions, the
 * normals, the places on the picture and the indices of each part, one part after another.
 */
export type StructureModel = MapFile & {
  parts: {
    vertices: number;
    indices: number;
    /** So many of the indices, from the first, stop a player. All of them if it isn't given. */
    solid?: number;
    isCutout?: boolean;
    picture: MapFile;
  }[];
};

export type StructureModels = Partial<Record<StructureKind, StructureModel>>;

export type MapManifest = {
  version: number;
  /** Added to the model's coordinates it gives the game's. */
  gameOrigin: Vec3;
  unitsPerUv: number;
  textureSize: number;
  layers: MapFile[];
  ground: { full: MapFile; light: MapFile };
  tiles: TileInfo[];
  /** Whatever isn't there is drawn as plain boxes. */
  structures?: StructureModels;
};

export const MAP_VERSION = 1;
export const STRUCTURES_VERSION = 1;

/** Named by their content, so they never change. */
export const isMapFile = (name: string) =>
  /^[0-9a-f]{20}\.(bin|webp)$/.test(name);

export const mapFilePath = (file: string) => `/api/map3d/files/${file}`;
