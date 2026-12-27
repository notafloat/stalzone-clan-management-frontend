import type { Vec3 } from "./field";

/**
 * Metres per second without any bonuses. The factors are from the game's own movement settings, and
 * 4.317 is how fast one walks in Minecraft, which the game grew out of.
 */
const WALK_SPEED = 4.317 * 0.95;
const RUN_FACTOR = 1.95;

/** The bonuses are in percent and have the same names as in the game. */
export function speedsOf({
  moveBonus,
  runBonus,
}: Pick<MapSettings, "moveBonus" | "runBonus">) {
  return {
    walk: WALK_SPEED * (1 + moveBonus / 100),
    run: WALK_SPEED * RUN_FACTOR * (1 + (moveBonus + runBonus) / 100),
  };
}

/**
 * The names are the game's. It doesn't say how many metres they are, so these are a guess that
 * everyone can correct by what they see in the game.
 */
export const VIEW_STEPS = [
  { id: "low", label: "Минимальная", metres: 64 },
  { id: "medium", label: "Низкая", metres: 80 },
  { id: "high", label: "Пониженная", metres: 96 },
  { id: "max", label: "Нормальная", metres: 128 },
] as const;

export type ViewStep = (typeof VIEW_STEPS)[number]["id"];
export type Quality = "light" | "full";

export type MapSettings = {
  /** «Скорость передвижения» and «Скорость бега», in percent. */
  moveBonus: number;
  runBonus: number;
  flySpeed: number;
  throwSpeed: number;
  ropeSpeed: number;
  fov: number;
  sensitivity: number;
  viewStep: ViewStep;
  viewMetres: Record<ViewStep, number>;
  /** Shows what is further than the view distance too, in other colours. */
  seesBeyond: boolean;
  /** Ropes in a bright colour. */
  showsRopes: boolean;
  quality: Quality;
};

export const LIMITS = {
  moveBonus: { min: -50, max: 100, step: 0.5 },
  runBonus: { min: -40, max: 100, step: 0.5 },
  flySpeed: { min: 2, max: 120, step: 1 },
  throwSpeed: { min: 8, max: 40, step: 1 },
  ropeSpeed: { min: 2, max: 25, step: 0.5 },
  fov: { min: 60, max: 120, step: 1 },
  sensitivity: { min: 0.2, max: 3, step: 0.1 },
  viewMetres: { min: 20, max: 600, step: 2 },
};

export const DEFAULT_SETTINGS: MapSettings = {
  moveBonus: 0,
  runBonus: 0,
  flySpeed: 25,
  throwSpeed: 20,
  // The game doesn't say how fast its ropes are, so this is a guess.
  ropeSpeed: 8,
  fov: 90,
  sensitivity: 1,
  viewStep: "max",
  viewMetres: { low: 64, medium: 80, high: 96, max: 128 },
  seesBeyond: true,
  showsRopes: true,
  quality: "full",
};

const clamp = (
  value: unknown,
  { min, max }: { min: number; max: number },
  fallback: number,
) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;

/** Turns whatever was stored into valid settings. */
export function parseSettings(
  value: unknown,
  defaults: MapSettings,
): MapSettings {
  const stored = (value ?? {}) as Partial<MapSettings>;
  const numbers = [
    "moveBonus",
    "runBonus",
    "flySpeed",
    "throwSpeed",
    "ropeSpeed",
    "fov",
    "sensitivity",
  ] as const;
  const settings = { ...defaults };
  for (const name of numbers) {
    settings[name] = clamp(stored[name], LIMITS[name], defaults[name]);
  }
  settings.viewMetres = { ...defaults.viewMetres };
  for (const { id } of VIEW_STEPS) {
    settings.viewMetres[id] = clamp(
      stored.viewMetres?.[id],
      LIMITS.viewMetres,
      defaults.viewMetres[id],
    );
  }
  const step = VIEW_STEPS.find(({ id }) => id === stored.viewStep);
  if (step) settings.viewStep = step.id;
  if (typeof stored.seesBeyond === "boolean") {
    settings.seesBeyond = stored.seesBeyond;
  }
  if (typeof stored.showsRopes === "boolean") {
    settings.showsRopes = stored.showsRopes;
  }
  if (stored.quality === "light" || stored.quality === "full") {
    settings.quality = stored.quality;
  }
  return settings;
}

/** In the order of their keys: 1, 2, 3. */
export const MODES = [
  { id: "top", label: "Сверху" },
  { id: "fly", label: "Полёт" },
  { id: "walk", label: "Прогулка" },
] as const;

export type Mode = (typeof MODES)[number]["id"];

/** As the game shows them: whole blocks. */
export const gameCoordinates = (at: Vec3, origin: Vec3) =>
  at.map((value, axis) => Math.floor(value + origin[axis])) as Vec3;
