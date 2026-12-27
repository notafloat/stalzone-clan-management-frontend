import type { Vec3 } from "./field";
import { SCOPES, type ScopeId } from "./weapons";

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
/** Whose grenades they look like: the game shows others to allies than to enemies. */
export type GrenadesOf = "allies" | "enemies";

/** At those they see; also into their sector when they see nobody; or not at all. */
export const ENEMY_FIRE = ["seen", "always", "off"] as const;
export type EnemyFire = (typeof ENEMY_FIRE)[number];

/** Where the floor that enemies see is marked. */
export const ENEMY_VIEWS = ["map", "everywhere", "off"] as const;
export type EnemyView = (typeof ENEMY_VIEWS)[number];

export type MapSettings = {
  /** «Скорость передвижения» and «Скорость бега», in percent. */
  moveBonus: number;
  runBonus: number;
  flySpeed: number;
  ropeSpeed: number;
  fov: number;
  sensitivity: number;
  viewStep: ViewStep;
  viewMetres: Record<ViewStep, number>;
  /** Shows what is further than the view distance too, in other colours. */
  seesBeyond: boolean;
  /** «Показывать траекторию броска». */
  showsThrowLine: boolean;
  seenBy: GrenadesOf;
  enemyFire: EnemyFire;
  enemyView: EnemyView;
  /** How wide they look, in degrees. */
  enemySector: number;
  hasShotSound: boolean;
  /** On the player's own gun. */
  scope: ScopeId;
  /** How fast a round leaves the launcher, in metres per second. */
  roundSpeed: number;
  /** Ropes in a bright colour. */
  showsRopes: boolean;
  quality: Quality;
};

/** As in the game: nobody sees wider, the enemies included. */
const MAX_FOV = 110;

export const LIMITS = {
  moveBonus: { min: -50, max: 100, step: 0.5 },
  runBonus: { min: -40, max: 100, step: 0.5 },
  flySpeed: { min: 2, max: 120, step: 1 },
  ropeSpeed: { min: 2, max: 25, step: 0.5 },
  fov: { min: 60, max: MAX_FOV, step: 1 },
  sensitivity: { min: 0.2, max: 3, step: 0.1 },
  enemySector: { min: 30, max: MAX_FOV, step: 5 },
  roundSpeed: { min: 30, max: 100, step: 1 },
  viewMetres: { min: 20, max: 600, step: 2 },
};

export const DEFAULT_SETTINGS: MapSettings = {
  moveBonus: 0,
  runBonus: 0,
  flySpeed: 25,
  // The game doesn't say how fast its ropes are, so this is a guess.
  ropeSpeed: 8,
  fov: 90,
  sensitivity: 1,
  viewStep: "max",
  viewMetres: { low: 64, medium: 80, high: 96, max: 128 },
  seesBeyond: true,
  showsThrowLine: true,
  seenBy: "allies",
  enemyFire: "seen",
  enemyView: "map",
  enemySector: MAX_FOV,
  hasShotSound: true,
  scope: "scope-kobra",
  // The game doesn't say it. This is how fast a real M203 shoots.
  roundSpeed: 76,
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
    "ropeSpeed",
    "fov",
    "sensitivity",
    "enemySector",
    "roundSpeed",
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
  if (typeof stored.showsThrowLine === "boolean") {
    settings.showsThrowLine = stored.showsThrowLine;
  }
  if (stored.seenBy === "allies" || stored.seenBy === "enemies") {
    settings.seenBy = stored.seenBy;
  }
  const scope = SCOPES.find(({ id }) => id === stored.scope);
  if (scope) settings.scope = scope.id;
  const fire = ENEMY_FIRE.find((one) => one === stored.enemyFire);
  if (fire) settings.enemyFire = fire;
  const view = ENEMY_VIEWS.find((one) => one === stored.enemyView);
  if (view) settings.enemyView = view;
  if (typeof stored.hasShotSound === "boolean") {
    settings.hasShotSound = stored.hasShotSound;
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

export const showsEnemyView = (view: EnemyView, mode: Mode) =>
  view === "everywhere" || (view === "map" && mode !== "walk");

/** For one button: what they see is hidden, or shown at least the way the player looks now. */
export const toggleEnemyView = (view: EnemyView, mode: Mode): EnemyView => {
  if (showsEnemyView(view, mode)) return "off";
  return mode === "walk" ? "everywhere" : "map";
};

/** As the game shows them: whole blocks. */
export const gameCoordinates = (at: Vec3, origin: Vec3) =>
  at.map((value, axis) => Math.floor(value + origin[axis])) as Vec3;
