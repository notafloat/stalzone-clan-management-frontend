// What can stand on the 3D map and be thrown on it, and the messages of those who are on it
// together. `scripts/live.mjs` runs this file as it is, so it imports nothing and only has types
// that can be removed.

/** Metres, in the coordinates of the model. */
export type Vec3 = [number, number, number];

/** A box of a structure, from the middle of its base. */
export type Box = {
  at: Vec3;
  size: Vec3;
  colour: string;
  /** Turned about the length of the structure, for a roof. Radians. */
  tilt?: number;
};

const STEEL = "#6b7076";
const STEEL_DARK = "#4a4f55";
const RUST = "#7d5a45";
const SAND = "#b39a6b";
const MESH = "#8d8f83";
const CANVAS = "#5c6345";
const CANVAS_DARK = "#4a5138";

/**
 * The names, the sizes and how many a clan may have at once are the game's. The boxes are only a
 * sketch: for the wheel, and for the map while the real models aren't there.
 */
export const STRUCTURES = [
  {
    id: "sheet",
    label: "Листовая баррикада",
    short: "Лист",
    limit: 10,
    boxes: [
      { at: [0, 0.88, -0.2], size: [1.6, 1.74, 0.08], colour: RUST },
      { at: [-0.66, 0.94, 0.1], size: [0.08, 1.88, 0.8], colour: STEEL_DARK },
      { at: [0.7, 0.94, 0.1], size: [0.08, 1.88, 0.8], colour: STEEL_DARK },
    ],
  },
  {
    id: "army",
    label: "Военная баррикада",
    short: "Военная",
    limit: 5,
    countsAs: "army",
    boxes: [
      { at: [0, 1.06, -1], size: [2.8, 2.13, 0.16], colour: STEEL },
      { at: [-1.6, 1.06, 0.1], size: [0.38, 2.1, 2.1], colour: STEEL_DARK },
      { at: [1.6, 1.06, 0.1], size: [0.38, 2.1, 2.1], colour: STEEL_DARK },
    ],
  },
  {
    id: "window",
    label: "Военная баррикада с окном",
    short: "С окном",
    limit: 5,
    countsAs: "army",
    boxes: [
      { at: [0, 0.6, -1], size: [2.8, 1.2, 0.16], colour: STEEL },
      { at: [0, 1.99, -1], size: [2.8, 0.28, 0.16], colour: STEEL },
      { at: [-1, 1.52, -1], size: [0.8, 0.66, 0.16], colour: STEEL },
      { at: [1, 1.52, -1], size: [0.8, 0.66, 0.16], colour: STEEL },
      { at: [-1.6, 1.06, 0.1], size: [0.38, 2.1, 2.1], colour: STEEL_DARK },
      { at: [1.6, 1.06, 0.1], size: [0.38, 2.1, 2.1], colour: STEEL_DARK },
    ],
  },
  {
    id: "gabion",
    label: "Габион с песком",
    short: "Габион",
    limit: 8,
    boxes: [
      { at: [0, 0.64, 0], size: [1.56, 1.28, 1.56], colour: MESH },
      { at: [0, 1.39, 0], size: [1.56, 0.22, 1.56], colour: SAND },
    ],
  },
  {
    id: "camp",
    label: "Палатка (мобильный лагерь)",
    short: "Палатка",
    limit: null,
    boxes: [
      { at: [0, 1, -2.6], size: [4.4, 2, 0.1], colour: CANVAS },
      { at: [-2.15, 1, 0], size: [0.1, 2, 5.2], colour: CANVAS },
      { at: [2.15, 1, 0], size: [0.1, 2, 5.2], colour: CANVAS },
      { at: [-1.4, 1, 2.6], size: [1.6, 2, 0.1], colour: CANVAS },
      { at: [1.4, 1, 2.6], size: [1.6, 2, 0.1], colour: CANVAS },
      { at: [0, 2.3, 0], size: [4.4, 0.6, 4.4], colour: CANVAS_DARK },
      { at: [0, 2.8, 0], size: [2.4, 0.4, 2.4], colour: CANVAS_DARK },
    ],
  },
] as const satisfies readonly {
  id: string;
  label: string;
  short: string;
  limit: number | null;
  /** Kinds with the same one share their limit. */
  countsAs?: string;
  boxes: readonly Box[];
}[];

export type StructureKind = (typeof STRUCTURES)[number]["id"];

/** Radius, time and whom it works on are from the game's item database. */
export const GRENADES = [
  {
    id: "smoke",
    label: "Завеса",
    radius: 6,
    seconds: 30,
    target: "Все",
    colour: "#cfd4d8",
  },
  {
    id: "napalm",
    label: "Напалм",
    radius: 4,
    seconds: 10,
    target: "Противники",
    colour: "#ff7a1f",
  },
  {
    id: "heal",
    label: "Подорожник",
    radius: 5,
    seconds: 15,
    target: "Союзники",
    colour: "#5fd36a",
  },
  {
    id: "flash",
    label: "Искра",
    radius: 12,
    seconds: 3,
    target: "Все",
    colour: "#fff3b0",
  },
  {
    id: "thunder",
    label: "Гром",
    radius: 6,
    // It works for 0.1 s. Longer here, or nobody would see where.
    seconds: 1.5,
    target: "Противники",
    colour: "#8fb8ff",
  },
  {
    id: "stink",
    label: "Вонючка",
    radius: 5,
    seconds: 10,
    target: "Противники",
    colour: "#b7c43a",
  },
] as const;

export type GrenadeKind = (typeof GRENADES)[number]["id"];

/** They go off when they touch something, or after this long. */
export const FUSE_SECONDS = 5;

export const structureOf = (kind: StructureKind) =>
  STRUCTURES.find(({ id }) => id === kind)!;
const countsAs = (kind: StructureKind) => {
  const structure = structureOf(kind);
  return "countsAs" in structure ? structure.countsAs : kind;
};
/** How many of the kind stand, with those that share its limit. */
export const countPlaced = (placed: readonly Placed[], kind: StructureKind) =>
  placed.filter((other) => countsAs(other.kind) === countsAs(kind)).length;
export const grenadeOf = (kind: GrenadeKind) =>
  GRENADES.find(({ id }) => id === kind)!;

/** What a clan puts up for itself, and where. */
export type Placed = {
  id: string;
  kind: StructureKind;
  at: Vec3;
  /** Radians. */
  turn: number;
  /** Who put it there. */
  by: string;
};

export type Throw = {
  id: string;
  kind: GrenadeKind;
  from: Vec3;
  velocity: Vec3;
  /** Where it went off, and how many seconds after the throw. */
  to: Vec3;
  flight: number;
  by: string;
};

export const STANCES = ["stand", "crouch", "prone"] as const;
export type Stance = (typeof STANCES)[number];

/** Where a player is and looks. Sent up to ten times a second, so it is short. */
export type Pose = {
  at: Vec3;
  yaw: number;
  pitch: number;
  stance: Stance;
  /** Looks from above or flies, so nobody stands at `at`. */
  isAway: boolean;
};

export type Person = {
  id: string;
  name: string;
  /** Picks a colour, the same for everyone. */
  number: number;
  pose: Pose | null;
};

/** Where the camera of the one who leads is, and what they show the others with it. */
export type CameraView = {
  /** From above `at` is the middle of the screen, otherwise it is the camera. */
  isTop: boolean;
  at: Vec3;
  yaw: number;
  pitch: number;
  /** How much of the map fits in the height of the screen, from above. */
  metres: number;
  /** Everything higher is hidden, from above. */
  cut: number | null;
  ruler: [Vec3, Vec3] | null;
  sight: { at: Vec3; stance: Stance } | null;
};

/** What was put up at once, from a saved plan. */
export type Layout = {
  name: string;
  placed: Placed[];
};

/** What a browser sends. */
export type ToServer =
  | { t: "pose"; pose: Pose }
  | { t: "put"; placed: Omit<Placed, "by"> }
  | { t: "remove"; id: string }
  | { t: "clear" }
  | { t: "throw"; thrown: Omit<Throw, "by"> }
  | { t: "ping"; at: Vec3 }
  | { t: "load"; layout: Layout }
  | { t: "lead"; isOn: boolean }
  | { t: "view"; view: CameraView };

/** What it gets. */
export type ToBrowser =
  | {
      t: "welcome";
      you: string;
      people: Person[];
      placed: Placed[];
      /** `age`: how long ago they were thrown, in seconds. */
      thrown: (Throw & { age: number })[];
      /** Who leads, and where they look. */
      lead: string | null;
      view: CameraView | null;
    }
  | { t: "join"; person: Person }
  | { t: "leave"; id: string }
  | { t: "poses"; poses: Record<string, Pose> }
  | { t: "put"; placed: Placed }
  | { t: "remove"; ids: string[] }
  | { t: "throw"; thrown: Throw }
  | { t: "ping"; at: Vec3; by: string }
  | { t: "loaded"; layout: Layout; by: string }
  | { t: "lead"; id: string | null }
  | { t: "view"; view: CameraView }
  | { t: "refused"; text: string; id?: string };

export const MAX_PLACED = 200;
export const MAX_PLAN_NAME_LENGTH = 60;
const MAX_COORDINATE = 5000;
const MAX_SPEED = 100;

export const isNumber = (value: unknown, limit: number): value is number =>
  typeof value === "number" && Math.abs(value) <= limit;

export const isVector = (
  value: unknown,
  limit = MAX_COORDINATE,
): value is Vec3 =>
  Array.isArray(value) &&
  value.length === 3 &&
  value.every((part) => isNumber(part, limit));

const isId = (value: unknown): value is string =>
  typeof value === "string" && /^[\w-]{1,40}$/.test(value);

export function parsePose(value: unknown): Pose | null {
  const { at, yaw, pitch, stance, isAway } = (value ?? {}) as Pose;
  return isVector(at) &&
    isNumber(yaw, 100) &&
    isNumber(pitch, 100) &&
    STANCES.includes(stance) &&
    typeof isAway === "boolean"
    ? { at, yaw, pitch, stance, isAway }
    : null;
}

export function parsePlaced(value: unknown): Omit<Placed, "by"> | null {
  const { id, kind, at, turn } = (value ?? {}) as Placed;
  return isId(id) &&
    STRUCTURES.some((structure) => structure.id === kind) &&
    isVector(at) &&
    isNumber(turn, 100)
    ? { id, kind, at, turn }
    : null;
}

export function parseThrow(value: unknown): Omit<Throw, "by"> | null {
  const { id, kind, from, velocity, to, flight } = (value ?? {}) as Throw;
  return isId(id) &&
    GRENADES.some((grenade) => grenade.id === kind) &&
    isVector(from) &&
    isVector(velocity, MAX_SPEED) &&
    isVector(to) &&
    isNumber(flight, FUSE_SECONDS) &&
    flight >= 0
    ? { id, kind, from, velocity, to, flight }
    : null;
}

/** Only what may stand together: a list from elsewhere could have more than the limits allow. */
export function parsePlacedList(value: unknown, by = ""): Placed[] {
  const all: Placed[] = [];
  for (const item of Array.isArray(value) ? value : []) {
    const placed = parsePlaced(item);
    if (!placed || all.some(({ id }) => id === placed.id)) continue;
    if (whyNotPlaced(all, placed.kind) === null) all.push({ ...placed, by });
  }
  return all;
}

export function parseLayout(value: unknown): Layout | null {
  const { name, placed } = (value ?? {}) as Layout;
  if (typeof name !== "string" || name.length > MAX_PLAN_NAME_LENGTH) {
    return null;
  }
  return { name, placed: parsePlacedList(placed) };
}

function parseView(value: unknown): CameraView | null {
  const view = (value ?? {}) as CameraView;
  const { isTop, at, yaw, pitch, metres, cut, ruler, sight } = view;
  const isValid =
    typeof isTop === "boolean" &&
    isVector(at) &&
    isNumber(yaw, 1000) &&
    isNumber(pitch, 100) &&
    isNumber(metres, MAX_COORDINATE) &&
    metres > 0 &&
    (cut === null || isNumber(cut, MAX_COORDINATE)) &&
    (ruler === null ||
      (Array.isArray(ruler) &&
        ruler.length === 2 &&
        ruler.every((end) => isVector(end)))) &&
    (sight === null || (isVector(sight?.at) && STANCES.includes(sight.stance)));
  if (!isValid) return null;
  return {
    isTop,
    at,
    yaw,
    pitch,
    metres,
    cut,
    ruler,
    sight: sight && { at: sight.at, stance: sight.stance },
  };
}

/** Null for anything that isn't a valid message. */
export function parseMessage(text: string): ToServer | null {
  let value: Record<string, unknown>;
  try {
    value = JSON.parse(text) ?? {};
  } catch {
    return null;
  }
  switch (value.t) {
    case "pose": {
      const pose = parsePose(value.pose);
      return pose && { t: "pose", pose };
    }
    case "put": {
      const placed = parsePlaced(value.placed);
      return placed && { t: "put", placed };
    }
    case "throw": {
      const thrown = parseThrow(value.thrown);
      return thrown && { t: "throw", thrown };
    }
    case "remove":
      return isId(value.id) ? { t: "remove", id: value.id } : null;
    case "ping":
      return isVector(value.at) ? { t: "ping", at: value.at } : null;
    case "clear":
      return { t: "clear" };
    case "load": {
      const layout = parseLayout(value.layout);
      return layout && { t: "load", layout };
    }
    case "lead":
      return typeof value.isOn === "boolean"
        ? { t: "lead", isOn: value.isOn }
        : null;
    case "view": {
      const view = parseView(value.view);
      return view && { t: "view", view };
    }
    default:
      return null;
  }
}

/** Why one more can't be put up, or null if it can. */
export function whyNotPlaced(placed: readonly Placed[], kind: StructureKind) {
  const { limit, label } = structureOf(kind);
  if (limit !== null && countPlaced(placed, kind) >= limit) {
    return `${label}: можно поставить не больше ${limit}`;
  }
  return placed.length >= MAX_PLACED
    ? `На карте не больше ${MAX_PLACED} построек`
    : null;
}
