import { Box3, Line3, MathUtils, Matrix4, Ray, Vector3 } from "three";
import type { ExtendedTriangle } from "three-mesh-bvh";
import type { Stance } from "@/lib/map3d/field";
import { castRay, type Collider } from "./world";

const RADIUS = 0.3;
/** Lying down there is little room between the ground and the top of the back. */
const RADII: Record<Stance, number> = { stand: 0.3, crouch: 0.3, prone: 0.2 };
/** Of a player and of the eyes, by stance. */
export const HEIGHTS: Record<Stance, { body: number; eyes: number }> = {
  stand: { body: 1.8, eyes: 1.62 },
  crouch: { body: 1.35, eyes: 1.17 },
  prone: { body: 0.65, eyes: 0.45 },
};
/** Of the walking speed. From the game's own movement settings. */
const STANCE_SPEED: Record<Stance, number> = {
  stand: 1,
  crouch: 0.4,
  prone: 0.2,
};
/** The game grew out of Minecraft: its gravity, and a jump of 1.25 m. */
const GRAVITY = 32;
const JUMP_SPEED = 8.95;
const MAX_FALL_SPEED = 60;
/**
 * What a player walks up without a jump, by stance. On the ground the body only starts above it:
 * everything lower is for the feet, so neither a slope nor a kerb is a wall.
 */
const STEPS: Record<Stance, number> = { stand: 0.6, crouch: 0.6, prone: 0.3 };
/** Of the normal: what is steeper than 60° is no floor. */
const MIN_FLOOR = 0.5;
/** Of the way out of something: with less of it to the side, it is a floor or a ceiling. */
const MIN_WALL = 0.5;
/** The eyes follow the feet over a step this fast, and are never further off than this. */
const EYES_PER_SECOND = 14;
const MAX_EYES_BEHIND = 0.4;
const GROUND_GRIP = 14;
const AIR_GRIP = 2.5;
const STANCE_CHANGE_PER_SECOND = 9;
/** Nobody gets through a thin wall within one step of the simulation. */
const MAX_STEP = 0.12;
const MAX_SUBSTEPS = 40;

export type WalkInput = {
  /** From -1 to 1: to the right, and ahead. */
  right: number;
  ahead: number;
  isRunning: boolean;
  isJumping: boolean;
};

export type CollidersIn = (box: Box3) => Iterable<Collider>;

/** The middle, and points around it a little further than the body reaches. */
const FEET = [
  [0, 0],
  ...Array.from({ length: 8 }, (_, i) => {
    const angle = (i / 8) * Math.PI * 2;
    return [Math.cos(angle), Math.sin(angle)].map(
      (part) => part * (RADIUS + 0.04),
    );
  }),
];

const UP = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);
const segment = new Line3();
const localSegment = new Line3();
const localBox = new Box3();
const onTriangle = new Vector3();
const onSegment = new Vector3();
const push = new Vector3();
const turn = new Matrix4();
const turnBack = new Matrix4();
const ray = new Ray();

export class Walker {
  /** Of the feet. */
  readonly position = new Vector3();
  readonly velocity = new Vector3();
  stance: Stance = "stand";
  isOnGround = false;
  walkSpeed = 4.1;
  runSpeed = 8;

  private stanceEyes = HEIGHTS.stand.eyes;
  /** How far the eyes are from where they belong, after a step up or down. */
  private eyesBehind = 0;

  constructor(private readonly collidersIn: CollidersIn) {}

  get isMoving() {
    return Math.hypot(this.velocity.x, this.velocity.z) > 0.5;
  }

  /** Follows the stance and the ground smoothly. */
  get eyeHeight() {
    return this.stanceEyes + this.eyesBehind;
  }

  place(point: Vector3) {
    this.position.copy(point);
    this.eyesBehind = 0;
    this.velocity.set(0, 0, 0);
    this.isOnGround = false;
  }

  /** Something else moves the player, such as a rope. */
  carry(point: Vector3, velocity: Vector3) {
    this.position.copy(point);
    this.velocity.copy(velocity);
    this.isOnGround = false;
  }

  floorUnder(point: Vector3, above: number, below: number) {
    return this.footing(point, above, below);
  }

  /** Under the middle of the body too, not only under half a foot. */
  isFirmAt(point: Vector3) {
    const from = point.clone().setY(point.y + STEPS.stand);
    const floor = this.castDown(from, STEPS.stand * 2);
    return floor !== null && floor.normal.y >= MIN_FLOOR;
  }

  canStand(point: Vector3) {
    return this.fits(point, "stand");
  }

  fits(point: Vector3, stance: Stance) {
    return (
      this.hasHeadroom(point, stance) &&
      this.pushFrom(point, stance).length() < 0.05
    );
  }

  /** The same place, a little to the side if a wall next to it is in the way. */
  besideWalls(point: Vector3, stance: Stance) {
    if (this.fits(point, stance)) return point;
    const aside = point.clone().add(this.pushFrom(point, stance));
    const floor = this.floorUnder(aside, 0.25, 0.25);
    if (floor === null || aside.distanceTo(point) > RADII[stance]) return null;
    aside.y = floor;
    return this.fits(aside, stance) ? aside : null;
  }

  /** The first thing on the way that a player can't go through. */
  cast(from: Vector3, direction: Vector3, far: number) {
    ray.origin.copy(from);
    ray.direction.copy(direction);
    const end = ray.at(far, new Vector3());
    const box = new Box3().setFromPoints([from, end]).expandByScalar(0.05);
    return castRay(this.collidersIn(box), ray, far);
  }

  /** Down to the first floor under the point, if there is one. */
  settle(point: Vector3, reach = 400) {
    const floor = this.rayDown(point, reach);
    this.place(floor ?? point);
    return floor !== null;
  }

  /** False if there is no room to get up. */
  setStance(stance: Stance) {
    if (HEIGHTS[stance].body > HEIGHTS[this.stance].body) {
      const moved = this.position.clone();
      this.pushOut(moved, stance);
      const { x, z } = this.position;
      const shift = Math.hypot(moved.x - x, moved.z - z);
      if (shift > 0.15 || !this.hasHeadroom(this.position, stance)) {
        return false;
      }
    }
    this.stance = stance;
    return true;
  }

  update(seconds: number, input: WalkInput, yaw: number) {
    const { right, ahead, isRunning, isJumping } = input;
    const isMoving = right !== 0 || ahead !== 0;
    // As in the game, nobody runs backwards or without standing up.
    const isFast = isRunning && ahead > 0 && this.stance === "stand";
    const speed =
      (isFast ? this.runSpeed : this.walkSpeed) * STANCE_SPEED[this.stance];
    const length = Math.max(1, Math.hypot(right, ahead));
    const wantedX = isMoving
      ? ((right * Math.cos(yaw) - ahead * Math.sin(yaw)) / length) * speed
      : 0;
    const wantedZ = isMoving
      ? ((-right * Math.sin(yaw) - ahead * Math.cos(yaw)) / length) * speed
      : 0;

    if (isJumping && this.isOnGround && this.stance === "stand") {
      this.velocity.y = JUMP_SPEED;
      this.isOnGround = false;
    }

    const travel = Math.max(speed, this.velocity.length()) * seconds;
    const steps = Math.min(
      MAX_SUBSTEPS,
      Math.max(1, Math.ceil(travel / MAX_STEP)),
    );
    const step = seconds / steps;
    for (let i = 0; i < steps; i++) {
      const grip =
        1 - Math.exp(-(this.isOnGround ? GROUND_GRIP : AIR_GRIP) * step);
      this.velocity.x += (wantedX - this.velocity.x) * grip;
      this.velocity.z += (wantedZ - this.velocity.z) * grip;
      this.move(step);
    }

    const { eyes } = HEIGHTS[this.stance];
    const change = STANCE_CHANGE_PER_SECOND * seconds;
    this.stanceEyes += (eyes - this.stanceEyes) * Math.min(1, change);
    this.eyesBehind *= Math.exp(-EYES_PER_SECOND * seconds);
  }

  private move(seconds: number) {
    if (this.isOnGround) this.walk(seconds);
    else this.fall(seconds);
  }

  /** The feet go over the ground, up and down, and only what is higher than a step stops them. */
  private walk(seconds: number) {
    const { velocity } = this;
    velocity.y = 0;
    const { x, z } = velocity;
    // At the edge of something low the way goes on along it.
    const ways = [
      [x, z],
      [x, 0],
      [0, z],
    ];
    for (const [wayX, wayZ] of ways) {
      velocity.set(wayX, 0, wayZ);
      if (this.walkOn(seconds)) return;
    }
    velocity.set(0, 0, 0);
  }

  /** False, and nothing has changed, if the head doesn't fit there. */
  private walkOn(seconds: number) {
    const { position, velocity, stance } = this;
    const start = position.clone();
    position.addScaledVector(velocity, seconds);
    this.pushOut(position, stance);

    const step = STEPS[stance];
    const floor = this.footing(position, step, step);
    // Who is under something low already, after a load or a jump, has to get out.
    if (
      !this.hasHeadroom(position, stance, floor ?? position.y) &&
      this.hasHeadroom(start, stance)
    ) {
      position.copy(start);
      return false;
    }
    if (floor === null) {
      this.isOnGround = false;
      return true;
    }
    position.y = floor;
    this.eyesBehind = MathUtils.clamp(
      this.eyesBehind + start.y - floor,
      -MAX_EYES_BEHIND,
      MAX_EYES_BEHIND,
    );
    return true;
  }

  private fall(seconds: number) {
    const { position, velocity, stance } = this;
    const start = position.clone();
    velocity.y = Math.max(velocity.y - GRAVITY * seconds, -MAX_FALL_SPEED);
    const fallen = velocity.y * seconds;
    position.addScaledVector(velocity, seconds);
    const moved = this.resolve(position, HEIGHTS[stance].body);

    if (velocity.y > 0) {
      if (moved.y < -1e-4) velocity.y = 0; // The head is at the ceiling.
    } else {
      // Flat feet: half a foot over an edge is enough to land on it.
      const reach = Math.max(0, start.y - position.y);
      const floor = this.footing(position, reach + 0.05, 0.02);
      // Between two steep slopes there is no floor, but nowhere to fall either.
      const isStuck = position.y - start.y > fallen * 0.1;
      if (floor !== null || isStuck) {
        position.y = floor ?? position.y;
        velocity.y = 0;
        this.isOnGround = true;
      }
    }
    this.stopAgainst(moved);
  }

  /** What went into a wall is lost, and the rest slides along it. */
  private stopAgainst(moved: Vector3) {
    const wall = new Vector3(moved.x, 0, moved.z);
    if (wall.lengthSq() < 1e-8) return;
    wall.normalize();
    const into = this.velocity.dot(wall);
    if (into < 0) this.velocity.addScaledVector(wall, -into);
  }

  /** The height of the highest floor under any part of the feet, from so far above to so far below. */
  private footing(at: Vector3, above: number, below: number) {
    let highest: number | null = null;
    const from = new Vector3();
    for (const [x, z] of FEET) {
      from.set(at.x + x, at.y + above, at.z + z);
      const floor = this.castDown(from, above + below);
      if (!floor || floor.normal.y < MIN_FLOOR) continue;
      highest = Math.max(highest ?? -Infinity, floor.point.y);
    }
    return highest;
  }

  /** Nothing between the knees and the top of the head of who stands on this floor. */
  private hasHeadroom(at: Vector3, stance: Stance, floor = at.y) {
    const from = floor + STEPS[stance];
    ray.origin.set(at.x, from, at.z);
    ray.direction.copy(UP);
    const far = floor + HEIGHTS[stance].body - from;
    const box = new Box3(
      new Vector3(at.x - 0.1, from, at.z - 0.1),
      new Vector3(at.x + 0.1, from + far, at.z + 0.1),
    );
    return castRay(this.collidersIn(box), ray, far) === null;
  }

  private rayDown(from: Vector3, reach: number) {
    const origin = from.clone().addScaledVector(UP, 0.4);
    return this.castDown(origin, reach + 0.4)?.point ?? null;
  }

  private castDown(from: Vector3, reach: number) {
    ray.origin.copy(from);
    ray.direction.copy(DOWN);
    const box = new Box3(
      from.clone().add(new Vector3(-0.1, -reach, -0.1)),
      from.clone().add(new Vector3(0.1, 0.1, 0.1)),
    );
    return castRay(this.collidersIn(box), ray, reach);
  }

  /** Sideways out of the walls, for a body that starts a step above the ground. */
  private pushOut(position: Vector3, stance: Stance) {
    const moved = this.pushFrom(position, stance);
    position.add(moved);
    this.stopAgainst(moved);
  }

  private pushFrom(position: Vector3, stance: Stance) {
    const radius = RADII[stance];
    // The round end is the top of the head: what is right above it is in nobody's way.
    const top = HEIGHTS[stance].body - radius;
    return this.separate(
      new Vector3(0, STEPS[stance], 0).add(position),
      new Vector3(0, top, 0).add(position),
      radius,
      true,
    );
  }

  /** Pushes a whole body out of whatever it is in, and returns by how much. */
  private resolve(position: Vector3, height: number) {
    // Lying down is a low ball: a real body wouldn't turn round in a corridor.
    const top = Math.max(height - RADIUS, RADIUS + 0.001);
    const moved = this.separate(
      new Vector3(0, RADIUS, 0).add(position),
      new Vector3(0, top, 0).add(position),
      RADIUS,
      false,
    );
    position.add(moved);
    return moved;
  }

  /** How far a line this thick has to move to be out of everything. */
  private separate(
    from: Vector3,
    to: Vector3,
    radius: number,
    isLevel: boolean,
  ) {
    const total = new Vector3();
    segment.set(from, to);
    const reach = new Box3()
      .setFromPoints([from, to])
      .expandByScalar(radius + 0.05);

    for (const { bvh, matrix, inverse } of this.collidersIn(reach)) {
      const scale = matrix.getMaxScaleOnAxis();
      localSegment.copy(segment).applyMatrix4(inverse);
      localBox
        .setFromPoints([localSegment.start, localSegment.end])
        .expandByScalar(radius / scale);
      turn.extractRotation(matrix);
      turnBack.copy(turn).transpose();
      bvh.shapecast({
        intersectsBounds: (box) => box.intersectsBox(localBox),
        intersectsTriangle: (triangle: ExtendedTriangle) => {
          const distance =
            scale *
            triangle.closestPointToSegment(localSegment, onTriangle, onSegment);
          if (distance >= radius) return;
          push.subVectors(onSegment, onTriangle);
          // Right on the triangle there is no direction: its own one is the way out.
          if (push.lengthSq() < 1e-12) triangle.getNormal(push);
          push.applyMatrix4(turn).normalize();
          let depth = radius - distance;
          if (isLevel) {
            // Floors are for the feet, and ceilings for the head.
            const sideways = Math.hypot(push.x, push.z);
            if (sideways < MIN_WALL) return;
            depth /= sideways;
            push.setY(0).normalize();
            depth = Math.min(depth, radius);
          }
          push.multiplyScalar(depth);
          total.add(push);
          push.applyMatrix4(turnBack).divideScalar(scale);
          localSegment.start.add(push);
          localSegment.end.add(push);
        },
      });
      segment.start.copy(from).add(total);
      segment.end.copy(to).add(total);
    }
    return total;
  }
}
