import {
  GRENADES,
  isRound,
  stanceOfEnemy,
  STRUCTURES,
} from "@/lib/map3d/field";
import { SCOPES, type ScopeId } from "@/lib/map3d/weapons";
import type { Action } from "./actions";
import type { Tool } from "./tools";

export type WheelKind =
  "structures" | "grenades" | "rounds" | "enemies" | "scopes";

export type Choice = Tool | Action | ScopeId;

/** What a wheel offers. The one with actions is for something on the map. */
export type Offer = {
  kind: WheelKind | "actions";
  title: string;
  choices: readonly Choice[];
};

const KINDS = STRUCTURES.map(({ id }) => id);
const THROWN = GRENADES.map(({ id }) => id);

export const WHEELS: Record<
  WheelKind,
  { title: string; choices: readonly Choice[] }
> = {
  structures: {
    title: "Постройки",
    choices: KINDS.filter((id) => !stanceOfEnemy(id)),
  },
  grenades: {
    title: "Гранаты",
    choices: THROWN.filter((id) => !isRound(id)),
  },
  rounds: { title: "Подствольник", choices: THROWN.filter(isRound) },
  enemies: { title: "Враги", choices: KINDS.filter(stanceOfEnemy) },
  scopes: { title: "Прицелы", choices: SCOPES.map(({ id }) => id) },
};

export const WHEEL_KEYS: Partial<Record<string, WheelKind>> = {
  KeyC: "structures",
  KeyG: "grenades",
  KeyB: "enemies",
  KeyT: "scopes",
};

/** Pixels. In the hole nothing is chosen. */
export const WHEEL_RADIUS = 168;
export const WHEEL_HOLE = 56;
/** A caught mouse goes no further than this, so that turning back is quick. */
const MAX_REACH = 96;
const MIN_MOVE = 6;
/** A shorter press leaves the wheel open, to choose with a click. */
const TAP_MS = 250;

export type Point = { x: number; y: number };

export type WheelView = Offer & {
  /** The middle, from the corner of the canvas. */
  at: Point;
  chosen: Choice | null;
};

export const isAction = (choice: Choice): choice is Action =>
  choice.startsWith("act-");
export const isScope = (choice: Choice): choice is ScopeId =>
  choice.startsWith("scope-");

/** The first choice is at the top, the others follow clockwise. */
function choiceAt(choices: readonly Choice[], { x, y }: Point) {
  if (Math.hypot(x, y) < WHEEL_HOLE) return null;
  const turn = Math.atan2(x, -y) / (Math.PI * 2);
  return choices[Math.round((turn + 1) * choices.length) % choices.length];
}

/** Hold a key or the right button, move the mouse towards a thing, and let go. */
export class ToolWheel {
  private view: WheelView | null = null;
  /** Where the mouse points, from the middle. */
  private aim: Point = { x: 0, y: 0 };
  private start: Point | null = null;
  private openedAt = 0;

  constructor(private readonly onChange: (view: WheelView | null) => void) {}

  get kind() {
    return this.view?.kind ?? null;
  }

  get chosen() {
    return this.view?.chosen ?? null;
  }

  /** `pointer` is null if the mouse is caught or not over the canvas. */
  open(offer: Offer, pointer: Point | null, canvas: Point) {
    const within = (value: number, size: number) =>
      size < WHEEL_RADIUS * 2
        ? size / 2
        : Math.min(Math.max(value, WHEEL_RADIUS), size - WHEEL_RADIUS);
    const middle = { x: canvas.x / 2, y: canvas.y / 2 };
    const { x, y } = pointer ?? middle;
    this.aim = { x: 0, y: 0 };
    this.start = pointer;
    this.openedAt = performance.now();
    this.view = {
      ...offer,
      at: { x: within(x, canvas.x), y: within(y, canvas.y) },
      chosen: null,
    };
    this.onChange(this.view);
  }

  close() {
    if (!this.view) return;
    this.view = null;
    this.onChange(null);
  }

  /** The mouse is caught, so it only says how far it went. */
  moveBy(x: number, y: number) {
    const next = { x: this.aim.x + x, y: this.aim.y + y };
    const shrink = Math.min(1, MAX_REACH / Math.hypot(next.x, next.y));
    this.aim = { x: next.x * shrink, y: next.y * shrink };
    this.choose();
  }

  moveTo(pointer: Point) {
    if (!this.view) return;
    // At the edge of the map the wheel is not under the mouse from the start.
    if (this.start) {
      const { x, y } = this.start;
      if (Math.hypot(pointer.x - x, pointer.y - y) < MIN_MOVE) return;
      this.start = null;
    }
    const { at } = this.view;
    this.aim = { x: pointer.x - at.x, y: pointer.y - at.y };
    this.choose();
  }

  /** The key went up. Returns what was chosen, if the wheel is done. */
  letGo(kind: Offer["kind"]) {
    if (this.view?.kind !== kind) return null;
    const { chosen } = this.view;
    if (chosen || performance.now() - this.openedAt > TAP_MS) this.close();
    return chosen;
  }

  private choose() {
    if (!this.view) return;
    const chosen = choiceAt(this.view.choices, this.aim);
    if (chosen === this.view.chosen) return;
    this.view = { ...this.view, chosen };
    this.onChange(this.view);
  }
}
