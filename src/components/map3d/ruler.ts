import { Group, Ray, Vector3 } from "three";
import { STANCES, type Stance, type Vec3 } from "@/lib/map3d/field";
import { FlightLine } from "./gear";
import { HEIGHTS } from "./walker";
import type { Hit } from "./world";

/** What is seen of the target. */
export type Sighting = "all" | "part" | "none";

export type RulerReport = {
  metres: number;
  /** Along the ground, and up from the first point to the second. */
  flat: number;
  rise: number;
  /**
   * By the stance of the one who shoots, and then of the target. Null instead of stances if there
   * is no floor under a point, as on a wall.
   */
  from: Stance[] | null;
  to: Stance[] | null;
  sightings: Sighting[][];
  /** How far the first thing on the way is, if both stand. */
  blockedAt: number | null;
  /** The buildings on the way are still coming in full. */
  isRough: boolean;
};

/** Nothing of what a point stands on may count as an obstacle. */
const MARGIN = 0.15;
const GREEN = "#69f08a";
const RED = "#ff5c5c";

export type Cast = (ray: Ray, far: number) => Hit | null;

type End = { at: Vector3; isFloor: boolean };

/** The distance between two points, and whether one can be shot at from the other. */
export class Ruler {
  readonly group = new Group();
  report: RulerReport | null = null;
  private from: End | null = null;
  private to: End | null = null;
  private readonly free = new FlightLine(GREEN);
  private readonly blocked = new FlightLine(RED);

  constructor() {
    this.group.add(this.free.group, this.blocked.group);
    this.hideLines();
  }

  get start() {
    return this.from?.at ?? null;
  }

  get ends(): [Vector3, Vector3] | null {
    return this.from && this.to ? [this.from.at, this.to.at] : null;
  }

  get points(): [Vec3, Vec3] | null {
    const { ends } = this;
    const round = (at: Vector3) =>
      at.toArray().map((value) => Math.round(value * 100) / 100) as Vec3;
    return ends && [round(ends[0]), round(ends[1])];
  }

  /** The first point, or the second one. The next after that starts anew. */
  add(at: Vector3, cast: Cast) {
    const end = { at: at.clone(), isFloor: isFloor(at, cast) };
    if (this.from && !this.to) this.to = end;
    else {
      this.clear();
      this.from = end;
    }
  }

  clear() {
    this.from = null;
    this.to = null;
    this.report = null;
    this.hideLines();
  }

  measure(cast: Cast, isRough: boolean) {
    const { from, to } = this;
    if (!from || !to) return;
    const heights = (end: End) =>
      end.isFloor
        ? STANCES.map((stance) => {
            const { eyes, body } = HEIGHTS[stance];
            return { eyes, middle: body / 2 };
          })
        : [{ eyes: 0, middle: 0 }];
    const change = to.at.clone().sub(from.at);
    const sightings = heights(from).map(({ eyes }) =>
      heights(to).map((target): Sighting => {
        const eye = raised(from.at, eyes);
        const parts = [target.eyes, target.middle].map(
          (height) => blockedAfter(eye, raised(to.at, height), cast) === null,
        );
        return parts.every(Boolean)
          ? "all"
          : parts.some(Boolean)
            ? "part"
            : "none";
      }),
    );
    const [eye, head] = this.sightLine()!;
    this.report = {
      metres: change.length(),
      flat: Math.hypot(change.x, change.z),
      rise: change.y,
      from: from.isFloor ? [...STANCES] : null,
      to: to.isFloor ? [...STANCES] : null,
      sightings,
      blockedAt: blockedAfter(eye, head, cast),
      isRough,
    };
  }

  /** From one who stands to one who stands. */
  private sightLine() {
    const { from, to } = this;
    if (!from || !to) return null;
    const { eyes } = HEIGHTS.stand;
    return [from, to].map((end) => raised(end.at, end.isFloor ? eyes : 0));
  }

  /** Where its two labels go. */
  get marks() {
    const line = this.sightLine();
    if (!line || !this.report) return null;
    const { blockedAt } = this.report;
    const [eye, head] = line;
    const direction = head.clone().sub(eye).normalize();
    return {
      middle: eye.clone().lerp(head, 0.5),
      obstacle:
        blockedAt === null
          ? null
          : eye.clone().addScaledVector(direction, blockedAt),
    };
  }

  /** `next` is where the pointer is, while the second point isn't chosen. */
  draw(thickness: number, next: Vector3 | null) {
    this.hideLines();
    const { marks } = this;
    if (marks) {
      const [eye, head] = this.sightLine()!;
      const end = marks.obstacle ?? head;
      this.free.show([eye, end], thickness);
      if (marks.obstacle) this.blocked.show([end, head], thickness);
    } else if (this.from && next) {
      this.free.show([this.from.at, next], thickness);
    }
  }

  private hideLines() {
    this.free.hide();
    this.blocked.hide();
  }

  dispose() {
    this.free.dispose();
    this.blocked.dispose();
  }
}

const raised = (at: Vector3, height: number) => at.clone().setY(at.y + height);

export function isFloor(at: Vector3, cast: Cast) {
  const ray = new Ray(raised(at, 0.2), new Vector3(0, -1, 0));
  const hit = cast(ray, 0.4);
  return hit !== null && hit.normal.y > 0.5;
}

/** Metres to the first thing between two points, or null if there is none. */
function blockedAfter(from: Vector3, to: Vector3, cast: Cast) {
  const distance = from.distanceTo(to);
  if (distance <= MARGIN * 2) return null;
  const direction = to.clone().sub(from).normalize();
  const start = from.clone().addScaledVector(direction, MARGIN);
  const hit = cast(new Ray(start, direction), distance - MARGIN * 2);
  return hit ? hit.distance + MARGIN : null;
}
