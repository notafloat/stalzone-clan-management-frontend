import {
  BoxGeometry,
  Group,
  Line3,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from "three";
import { ROPES } from "@/lib/map3d/ropes";
import type { Walker } from "./walker";

export const ROPE_COLOUR = "#00e5ff";
/** From the shoulders to the rope. */
const REACH = 2.6;
const SHOULDERS = 1.4;
/** From the feet to the hands that hold the rope. */
const HANG = 2.05;
/** The ends are in a wall or at a post, so nobody goes right up to them. */
const END_GAP = 0.8;
const TOP_GAP = 0.3;
/** Whoever takes hold this close to an end goes to the other one. */
const NEAR_END = 2.5;
const CATCH_SECONDS = 0.25;
const STEP_OFF_SECONDS = 0.35;
/** Until the full speed. */
const START_SECONDS = 0.4;
const UP = new Vector3(0, 1, 0);

class Rope {
  readonly line: Line3;
  readonly length: number;
  readonly isUpright: boolean;
  /** How far along it the hands may be. */
  readonly min: number;
  readonly max: number;

  constructor(
    readonly id: string,
    from: Vector3,
    to: Vector3,
    isUpright: boolean,
  ) {
    this.line = new Line3(from, to);
    this.length = this.line.distance();
    this.isUpright = isUpright;
    this.min = isUpright ? TOP_GAP : END_GAP;
    this.max = this.length - (isUpright ? HANG : END_GAP);
  }

  at(along: number, target = new Vector3()) {
    return this.line.at(along / this.length, target);
  }

  nearest(point: Vector3) {
    const share = this.line.closestPointToPointParameter(point, true);
    return MathUtils.clamp(share * this.length, this.min, this.max);
  }
}

const ropes = ROPES.map(
  ({ id, ends: [from, to], isUpright = false }) =>
    new Rope(id, new Vector3(...from), new Vector3(...to), isUpright),
);

/** False if a wall is between them. */
export type IsClear = (from: Vector3, to: Vector3) => boolean;

type Reachable = { rope: Rope; along: number; hold: Vector3 };

/** The rope that the player can take hold of from where they stand. */
export function ropeInReach(feet: Vector3, isClear: IsClear): Reachable | null {
  const shoulders = feet.clone().addScaledVector(UP, SHOULDERS);
  let best: Reachable | null = null;
  let least = REACH;
  for (const rope of ropes) {
    const along = rope.nearest(shoulders);
    const hold = rope.at(along);
    // An upright one is within reach at any height of it, though its hold is above the head.
    const distance = rope.line
      .closestPointToPoint(shoulders, true, new Vector3())
      .distanceTo(shoulders);
    if (distance >= least || !isClear(shoulders, hold)) continue;
    least = distance;
    best = { rope, along, hold };
  }
  return best;
}

/** One player on a rope, from taking hold of it to standing at its other end. */
export class RopeRide {
  private readonly rope: Rope;
  private along: number;
  /** 1 towards the second end. */
  private readonly direction: 1 | -1;
  private speed = 0;
  /** Of the feet over where they would hang, where the floor is close. */
  private lift = 0;
  /** Between the rope and the ground, at the beginning and at the end. */
  private step: { from: Vector3; to: Vector3 | null; time: number } | null;

  constructor(
    { rope, along }: Reachable,
    look: Vector3,
    private readonly walker: Walker,
    private readonly isClear: IsClear,
  ) {
    this.rope = rope;
    this.along = along;
    const axis = rope.line.delta(new Vector3());
    const near = Math.min(NEAR_END, (rope.max - rope.min) / 3);
    this.direction =
      along < rope.min + near
        ? 1
        : along > rope.max - near
          ? -1
          : look.dot(axis) >= 0
            ? 1
            : -1;
    this.step = { from: walker.position.clone(), to: null, time: 0 };
    this.lift = this.liftAt(rope.at(along));
  }

  /** Where it ends: that has to be loaded before anybody steps off. */
  get end() {
    return this.rope.at(this.direction > 0 ? this.rope.max : this.rope.min);
  }

  /** False once the player is off the rope. */
  update(seconds: number, fullSpeed: number, isEndReady: boolean): boolean {
    const { rope, walker, step } = this;
    if (step?.to) {
      step.time += seconds / STEP_OFF_SECONDS;
      // Up to a roof first, and then over its edge.
      const isUp = step.to.y > step.from.y + 0.5;
      const at = step.from.clone();
      at.lerp(step.to, MathUtils.smoothstep(step.time, isUp ? 0.4 : 0, 1));
      const rise = MathUtils.smoothstep(step.time, 0, isUp ? 0.6 : 1);
      at.y = MathUtils.lerp(step.from.y, step.to.y, rise);
      walker.carry(at, new Vector3());
      return step.time < 1;
    }

    this.speed = Math.min(
      fullSpeed,
      this.speed + (fullSpeed * seconds) / START_SECONDS,
    );
    const last = this.direction > 0 ? rope.max : rope.min;
    const left = Math.abs(last - this.along);
    const go = Math.min(left, this.speed * seconds);
    this.along += go * this.direction;
    const hands = rope.at(this.along);
    this.lift += (this.liftAt(hands) - this.lift) * Math.min(1, 10 * seconds);
    const feet = hands.clone().addScaledVector(UP, this.lift - HANG);
    const velocity = rope.line
      .delta(new Vector3())
      .setLength(this.speed * this.direction);

    if (step) {
      step.time += seconds / CATCH_SECONDS;
      feet.lerpVectors(step.from, feet, Math.min(1, step.time));
      if (step.time >= 1) this.step = null;
    }
    walker.carry(feet, velocity);
    if (left > go) return true;

    if (!isEndReady) return true;
    // At the bottom of an upright one the ground is right below.
    const isAtBottom = rope.isUpright && this.direction > 0;
    // Through a hole in the wall or onto the floor below, or else up to the edge of a roof.
    const spot = isAtBottom
      ? null
      : (this.spotAround(feet, 1) ?? this.spotAround(feet, HANG + 2));
    if (!spot) {
      walker.carry(feet, new Vector3());
      return false;
    }
    this.step = { from: feet, to: spot, time: 0 };
    return true;
  }

  private spotAround(feet: Vector3, reach: number) {
    const { walker, isClear, rope } = this;
    return findSpot(walker, isClear, feet, reach, rope.isUpright);
  }

  private liftAt(hands: Vector3) {
    if (this.rope.isUpright) return 0;
    const below = hands.clone().addScaledVector(UP, -HANG);
    const floor = this.walker.floorUnder(below, HANG - 0.3, 0);
    return floor === null ? 0 : floor - below.y;
  }
}

/**
 * The closest place to stand on around the feet, up to `reach` above them.
 * With `isAtTop` nobody wants one that is further down.
 */
export function findSpot(
  walker: Walker,
  isClear: IsClear,
  feet: Vector3,
  reach: number,
  isAtTop: boolean,
) {
  const chest = feet.clone().addScaledVector(UP, SHOULDERS);
  let best: Vector3 | null = null;
  let least = Infinity;
  for (let radius = 0; radius <= 2.6; radius += 0.2) {
    for (let i = 0; i < (radius ? 16 : 1); i++) {
      const angle = (i / 16) * Math.PI * 2;
      const spot = feet.clone();
      spot.x += Math.cos(angle) * radius;
      spot.z += Math.sin(angle) * radius;
      const floor = walker.floorUnder(spot, reach, 2.2);
      if (floor === null) continue;
      spot.y = floor;
      const rise = floor - feet.y;
      // Nobody climbs up to step off onto a ledge further down.
      const weight = isAtTop && rise < 0 ? 2 : 0.5;
      const slip = walker.isFirmAt(spot) ? 0 : 1.5;
      const cost = radius + Math.abs(rise) * weight + slip;
      if (cost >= least || !walker.canStand(spot)) continue;
      const above = spot.clone().addScaledVector(UP, SHOULDERS);
      const corner = chest.clone().setY(Math.max(chest.y, above.y));
      // From the spot, as the rope would be in the way of a look that starts in it.
      if (!isClear(above, corner)) continue;
      least = cost;
      best = spot;
    }
  }
  return best;
}

/** The ropes in a bright colour, and faintly through the walls before them. */
export class RopeMarks {
  readonly group = new Group();
  private readonly geometry = new BoxGeometry(1, 1, 1);
  private readonly front = new MeshBasicMaterial({ color: ROPE_COLOUR });
  private readonly behind = new MeshBasicMaterial({
    color: ROPE_COLOUR,
    transparent: true,
    opacity: 0.35,
    depthTest: false,
  });
  private readonly marks = ropes.map((rope) => {
    const mark = new Group();
    for (const material of [this.front, this.behind]) {
      mark.add(new Mesh(this.geometry, material));
    }
    rope.at(rope.length / 2, mark.position);
    mark.lookAt(rope.line.end);
    this.group.add(mark);
    return { rope, mark };
  });

  constructor() {
    for (const { mark } of this.marks) mark.children[1].renderOrder = 9;
  }

  /** What to write at them from above, where an upright one is only a dot. */
  get labels() {
    return this.marks.map(({ rope }) => ({
      id: `rope-${rope.id}`,
      at: rope.at(rope.length / 2),
      text: `${rope.isUpright ? "Подъём" : "Трос"} · ${Math.round(rope.length)} м`,
      colour: ROPE_COLOUR,
    }));
  }

  update(thickness: number, centre: Vector3, limit: number) {
    const nearest = new Vector3();
    for (const { rope, mark } of this.marks) {
      rope.line.closestPointToPoint(centre, true, nearest);
      mark.visible = nearest.distanceTo(centre) <= limit;
      const width = rope.isUpright ? thickness * 1.6 : thickness;
      mark.scale.set(width, width, rope.length);
    }
  }

  dispose() {
    this.geometry.dispose();
    this.front.dispose();
    this.behind.dispose();
  }
}
