import type { GrenadeKind, StructureKind } from "@/lib/map3d/field";

// What both the page and the engine need. Without three.js, so the page shows before that loads.

export type Tool =
  | StructureKind
  | GrenadeKind
  /** The player's own, on foot. */
  | "gun"
  /** Where the player stands. */
  | "stand"
  | "ping"
  | "remove"
  | "ruler"
  /** What is seen from a place. */
  | "sight";

export const keyOf = (tool: Tool) => {
  if (tool === "ping") return "Tab";
  if (tool === "ruler") return "L";
  if (tool === "sight") return "O";
  if (tool === "gun") return "5";
  if (tool === "vog") return "6";
  return null;
};

/** They stand out on the map, whatever is behind them. */
const PERSON_COLOURS = [
  "#4fc3f7",
  "#ffb74d",
  "#aed581",
  "#f06292",
  "#ba68c8",
  "#fff176",
  "#4db6ac",
  "#ff8a65",
  "#90a4ff",
  "#e6ee9c",
];

export const colourOf = (number: number) =>
  PERSON_COLOURS[number % PERSON_COLOURS.length];
