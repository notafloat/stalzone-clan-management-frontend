import type { Vec3 } from "./field";

/**
 * The ladders of the map that one can climb, in the coordinates of the model:
 * measured in its files, as they are only a part of a larger piece there.
 */
export const LADDERS: readonly {
  id: string;
  /** The middle of its lowest rung. */
  foot: Vec3;
  /** The height of its upper end. */
  top: number;
  /** Which way whoever climbs it is from it. */
  out: readonly [number, number];
}[] = [
  { id: "centre-north", foot: [63.68, 2.94, -47.75], top: 9.94, out: [0, -1] },
  { id: "centre-south", foot: [63.73, 2.94, 54.24], top: 9.94, out: [0, 1] },
  { id: "west-south", foot: [-134.86, 0.94, 171.48], top: 7.94, out: [-1, 0] },
  { id: "west-north", foot: [-134.8, 0.94, -164.45], top: 7.94, out: [-1, 0] },
  { id: "tower-low", foot: [172.74, 0.74, 374.2], top: 4.74, out: [0, 1] },
  { id: "tower-middle", foot: [158.98, 5.66, 373.1], top: 9.66, out: [0, -1] },
  { id: "tower-high", foot: [160.02, 9.94, 373.2], top: 13.94, out: [0, -1] },
];
