import { GRENADES, STRUCTURES } from "@/lib/map3d/field";
import type { Tool } from "./tools";

export type WheelKind = "structures" | "grenades";

export const WHEELS: Record<WheelKind, { title: string; tools: Tool[] }> = {
  structures: { title: "Постройки", tools: STRUCTURES.map(({ id }) => id) },
  grenades: { title: "Гранаты", tools: GRENADES.map(({ id }) => id) },
};

export const WHEEL_KEYS: Partial<Record<string, WheelKind>> = {
  KeyC: "structures",
  KeyG: "grenades",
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

export type WheelView = {
  kind: WheelKind;
  /** The middle, from the corner of the canvas. */
  at: Point;
  chosen: Tool | null;
};

/** The first tool is at the top, the others follow clockwise. */
function toolAt(kind: WheelKind, { x, y }: Point) {
  if (Math.hypot(x, y) < WHEEL_HOLE) return null;
  const { tools } = WHEELS[kind];
  const turn = Math.atan2(x, -y) / (Math.PI * 2);
  return tools[Math.round((turn + 1) * tools.length) % tools.length];
}

/** Hold a key, move the mouse towards a thing, and let go. */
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
  open(kind: WheelKind, pointer: Point | null, canvas: Point) {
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
      kind,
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
  letGo(kind: WheelKind) {
    if (this.view?.kind !== kind) return null;
    const { chosen } = this.view;
    if (chosen || performance.now() - this.openedAt > TAP_MS) this.close();
    return chosen;
  }

  private choose() {
    if (!this.view) return;
    const chosen = toolAt(this.view.kind, this.aim);
    if (chosen === this.view.chosen) return;
    this.view = { ...this.view, chosen };
    this.onChange(this.view);
  }
}
