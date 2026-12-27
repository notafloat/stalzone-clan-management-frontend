import type { Vec3 } from "./field";

/**
 * The ropes of the map, in the coordinates of the model. In the model they are a part of the wires,
 * so `scripts/build-map3d.mjs` can't tell them apart. The ends are read from their geometry.
 */
export const ROPES: readonly {
  id: string;
  /** Of an upright one the first is the top. */
  ends: readonly [Vec3, Vec3];
  isUpright?: boolean;
}[] = [
  {
    id: "yard-south",
    ends: [
      [50.7, 17.89, 186.79],
      [118.62, 15.87, 173.48],
    ],
  },
  {
    id: "yard-north",
    ends: [
      [54.54, 17.99, -175.87],
      [118.56, 15.83, -166.5],
    ],
  },
  {
    id: "centre",
    ends: [
      [28.37, 14.59, 46.43],
      [28.31, 14.59, -39.35],
    ],
  },
  {
    id: "centre-south",
    ends: [
      [24.5, 14.5, 51.01],
      [2.07, 10.73, 55.84],
    ],
  },
  {
    id: "centre-north",
    ends: [
      [24.36, 14.55, -44.06],
      [2, 10.74, -48.74],
    ],
  },
  {
    id: "lift-home-north",
    ends: [
      [268.78, 18.34, -128.05],
      [268.94, 2.47, -127.91],
    ],
    isUpright: true,
  },
  {
    id: "lift-home-south",
    ends: [
      [267.99, 18.34, 134.76],
      [268.15, 2.47, 134.9],
    ],
    isUpright: true,
  },
  {
    id: "lift-north",
    ends: [
      [66, 12.89, -61.45],
      [66, 3.14, -61.5],
    ],
    isUpright: true,
  },
  {
    id: "lift-south",
    ends: [
      [67.39, 12.92, 67.96],
      [67.47, 3.46, 68.06],
    ],
    isUpright: true,
  },
  {
    id: "lift-east",
    ends: [
      [201.27, 14.68, 3.96],
      [201.23, 9.62, 3.92],
    ],
    isUpright: true,
  },
];
