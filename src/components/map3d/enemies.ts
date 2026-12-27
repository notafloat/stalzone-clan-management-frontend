import {
  ConeGeometry,
  Group,
  MathUtils,
  Matrix4,
  Ray,
  Vector3,
  type Mesh,
} from "three";
import {
  MAX_ENEMIES,
  stanceOfEnemy,
  type Placed,
  type Stance,
} from "@/lib/map3d/field";
import type { EnemyFire } from "@/lib/map3d/settings";
import { disposeMany, manyOf, showMany } from "./tracers";
import { HEIGHTS } from "./walker";

export const ENEMY_COLOUR = "#ff5a4d";

// How they shoot is made up, not measured in the game: like a rifle in bursts.
const LOOK_EVERY_SECONDS = 0.2;
const REACTION_SECONDS = 0.35;
/** They go on shooting at the corner behind which somebody has gone. */
const KEEP_SECONDS = 1.5;
const SHOT_EVERY_SECONDS = 0.1;
const BURST = { least: 4, most: 9 };
const PAUSE = { least: 0.45, most: 1.1 };
/** Radians. They aim better the longer they see somebody. */
const SPREAD = { first: 0.04, settled: 0.014, settling: 1.5 };
const TURN_PER_SECOND = 7;
/** They don't shoot before they have turned this close to it. */
const AIMED = 0.12;
const SHOT_METRES = 300;
const BODY_RADIUS = 0.3;

const MUZZLES: Record<Stance, { up: number; ahead: number }> = {
  stand: { up: 1.25, ahead: 0.85 },
  crouch: { up: 0.95, ahead: 0.85 },
  prone: { up: 0.35, ahead: 0.95 },
};
const MUZZLE_RIGHT = 0.2;

const UP = new Vector3(0, 1, 0);

/** Somebody they can shoot at. */
export type Target = { id: string; at: Vector3; stance: Stance };

export type Enemy = { placed: Placed; mesh: Mesh };

export type Surroundings = {
  targets: readonly Target[];
  fire: EnemyFire;
  /** How far they see, in metres, and how wide, in radians. */
  range: number;
  sector: number;
  /** Some place that one of them sees, to keep it under fire. */
  pick: (placed: Placed) => Vector3 | null;
  /** No wall, no smoke between. */
  isClear: (from: Vector3, to: Vector3) => boolean;
  /** Where a bullet ends, or null if there is nothing that far. */
  hit: (ray: Ray, far: number) => Vector3 | null;
};

type State = {
  placed: Placed;
  yaw: number;
  target: string | null;
  isSeen: boolean;
  /** What they keep under fire while they see nobody. */
  sweep: Vector3 | null;
  /** What they shoot at, and how high it is over the feet of the target. */
  aim: Vector3;
  height: number;
  seenFor: number;
  lostFor: number;
  lookIn: number;
  blindFor: number;
  left: number;
  shotIn: number;
};

const between = ({ least, most }: { least: number; most: number }) =>
  least + Math.random() * (most - least);
/** Mostly small, both ways. */
const scatter = () => Math.random() + Math.random() + Math.random() - 1.5;
const turnBetween = (from: number, to: number) =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** The middle of the head of the figures, and how far its face is in front of that. */
const HEAD_HEIGHT: Record<Stance, number> = {
  stand: 1.65,
  crouch: 1.24,
  prone: 0.45,
};
const FACE = 0.15;
/** How far they look up and down together. */
export const UP_DOWN_DEGREES = 110;
export const UP_DOWN_SLOPE = Math.tan(MathUtils.degToRad(UP_DOWN_DEGREES / 2));

/** Where an enemy who stands there looks from. */
export const headAt = ({ x, y, z }: Vector3, stance: Stance, turn: number) =>
  new Vector3(
    x - Math.sin(turn) * FACE,
    y + HEAD_HEIGHT[stance],
    z - Math.cos(turn) * FACE,
  );

export const eyesOf = ({ at, kind, turn }: Placed) =>
  headAt(new Vector3(...at), stanceOfEnemy(kind) ?? "stand", turn);

/** Whether a shot goes through somebody, and after how many metres. */
export function metresTo({ at, stance }: Target, { origin, direction }: Ray) {
  const flat = direction.x ** 2 + direction.z ** 2;
  if (flat < 1e-6) return null;
  const x = at.x - origin.x;
  const z = at.z - origin.z;
  const metres = (x * direction.x + z * direction.z) / flat;
  if (metres <= 0) return null;
  const off = Math.hypot(direction.x * metres - x, direction.z * metres - z);
  const height = origin.y + direction.y * metres - at.y;
  const isHit =
    off < BODY_RADIUS && height > 0 && height < HEIGHTS[stance].body;
  return isHit ? metres : null;
}

/**
 * The enemies that were put up on the map look for players and shoot at them.
 * Every browser does this for itself, so in a room everyone sees other shots.
 */
export class Enemies {
  readonly group = new Group();
  /** To be seen and heard. */
  onShot: (from: Vector3, to: Vector3) => void = () => {};
  onHit: (target: string) => void = () => {};
  private readonly states = new Map<string, State>();
  /** From above, where the figures themselves are too small. */
  private readonly markers = manyOf(
    new ConeGeometry(0.75, 2, 3).rotateX(-Math.PI / 2).scale(1, 0.2, 1),
    MAX_ENEMIES,
    ENEMY_COLOUR,
  );

  constructor() {
    this.group.add(this.markers);
  }

  /** Something moves, so the picture has to be drawn again. */
  get isActive() {
    return [...this.states.values()].some(
      ({ target, blindFor }) => target !== null || blindFor > 0,
    );
  }

  update(
    seconds: number,
    enemies: readonly Enemy[],
    surroundings: Surroundings,
  ) {
    const ids = new Set(enemies.map(({ placed }) => placed.id));
    for (const id of this.states.keys()) {
      if (!ids.has(id)) this.states.delete(id);
    }
    for (const { placed, mesh } of enemies) {
      const state = this.stateOf(placed);
      if (seconds > 0) this.act(seconds, placed, state, surroundings);
      mesh.quaternion.setFromAxisAngle(UP, state.yaw);
    }
  }

  private stateOf(placed: Placed) {
    const { id, turn } = placed;
    let state = this.states.get(id);
    // Put elsewhere or turned, it starts anew.
    if (state?.placed !== placed) {
      state = {
        placed,
        yaw: turn,
        target: null,
        isSeen: false,
        sweep: null,
        aim: new Vector3(),
        height: 0,
        seenFor: 0,
        lostFor: 0,
        // Not all of them in the same frame.
        lookIn: Math.random() * LOOK_EVERY_SECONDS,
        blindFor: 0,
        left: 0,
        shotIn: 0,
      };
      this.states.set(id, state);
    }
    return state;
  }

  private act(
    seconds: number,
    placed: Placed,
    state: State,
    surroundings: Surroundings,
  ) {
    const { targets, fire } = surroundings;
    state.blindFor = Math.max(0, state.blindFor - seconds);
    state.shotIn -= seconds;
    state.lookIn -= seconds;
    if (state.blindFor > 0 || fire === "off") {
      state.target = null;
      state.isSeen = false;
    } else if (state.lookIn <= 0) {
      state.lookIn = LOOK_EVERY_SECONDS;
      this.look(placed, state, surroundings);
    }

    const target = targets.find(({ id }) => id === state.target);
    if (!target) state.target = null;
    if (target && state.isSeen) {
      state.seenFor += seconds;
      state.lostFor = 0;
      state.aim.copy(target.at);
      state.aim.y += state.height;
    } else if (target) {
      state.lostFor += seconds;
      if (state.lostFor > KEEP_SECONDS) state.target = null;
    }
    if (state.target === null) state.seenFor = 0;

    const eyes = eyesOf(placed);
    const isSweeping =
      fire === "always" && state.target === null && state.blindFor <= 0;
    if (!isSweeping) state.sweep = null;
    else if (state.left <= 0 && state.shotIn <= 0) {
      // Straight ahead if a wall is right before them.
      const ahead = new Vector3(0, 0, -20).applyAxisAngle(UP, placed.turn);
      state.sweep = surroundings.pick(placed) ?? ahead.add(eyes);
    }

    const goal = state.target === null ? state.sweep : state.aim;
    const heading = goal
      ? Math.atan2(eyes.x - goal.x, eyes.z - goal.z)
      : placed.turn;
    const turn = turnBetween(state.yaw, heading);
    const most = TURN_PER_SECOND * seconds;
    state.yaw += MathUtils.clamp(turn, -most, most);

    if (fire === "off" || state.blindFor > 0) return;
    const isReady = state.target !== null && state.seenFor > REACTION_SECONDS;
    if (!isReady && !state.sweep) return;
    if (Math.abs(turnBetween(state.yaw, heading)) > AIMED) return;
    if (state.shotIn > 0) return;
    if (state.left <= 0) state.left = Math.round(between(BURST));
    state.left--;
    state.shotIn = state.left > 0 ? SHOT_EVERY_SECONDS : between(PAUSE);
    this.shoot(placed, state, eyes, goal!, surroundings);
  }

  /** The nearest player in their sector, by whatever of them is to be seen. */
  private look(
    placed: Placed,
    state: State,
    { targets, range, sector, isClear }: Surroundings,
  ) {
    const eyes = eyesOf(placed);
    const near = targets
      .map((target) => ({ target, metres: target.at.distanceTo(eyes) }))
      .filter(({ target, metres }) => {
        const { x, z } = target.at;
        const heading = Math.atan2(eyes.x - x, eyes.z - z);
        const off = Math.abs(turnBetween(placed.turn, heading));
        return metres <= range && off <= sector / 2;
      })
      .sort((a, b) => a.metres - b.metres);
    for (const { target } of near) {
      const { body, eyes: head } = HEIGHTS[target.stance];
      for (const height of [body * 0.65, head, 0.25]) {
        const point = target.at.clone().setY(target.at.y + height);
        const { x, z } = point.clone().sub(eyes);
        const ahead = -Math.sin(placed.turn) * x - Math.cos(placed.turn) * z;
        if (Math.abs(point.y - eyes.y) > ahead * UP_DOWN_SLOPE) continue;
        if (!isClear(eyes, point)) continue;
        if (state.target !== target.id) state.seenFor = 0;
        state.target = target.id;
        state.height = height;
        state.isSeen = true;
        return;
      }
    }
    state.isSeen = false;
  }

  private shoot(
    placed: Placed,
    state: State,
    eyes: Vector3,
    goal: Vector3,
    { targets, hit }: Surroundings,
  ) {
    const direction = goal.clone().sub(eyes).normalize();
    const settled = Math.min(state.seenFor / SPREAD.settling, 1);
    const spread = MathUtils.lerp(SPREAD.first, SPREAD.settled, settled);
    const right = new Vector3().crossVectors(direction, UP).normalize();
    direction
      .addScaledVector(right, scatter() * spread)
      .addScaledVector(UP, scatter() * spread)
      .normalize();

    // From the eyes: the barrel may already be through a window or a wall.
    const ray = new Ray(eyes, direction);
    let to = hit(ray, SHOT_METRES) ?? ray.at(SHOT_METRES, new Vector3());
    let struck: Target | null = null;
    for (const target of targets) {
      const metres = metresTo(target, ray);
      if (metres === null || metres > to.distanceTo(eyes)) continue;
      to = ray.at(metres, new Vector3());
      struck = target;
    }
    const { up, ahead } = MUZZLES[stanceOfEnemy(placed.kind) ?? "stand"];
    const from = new Vector3(MUZZLE_RIGHT, up, -ahead)
      .applyAxisAngle(UP, state.yaw)
      .add(new Vector3(...placed.at));
    this.onShot(from, to);
    if (struck) this.onHit(struck.id);
  }

  /** A flash works on them as on the players. */
  blind(
    at: Vector3,
    radius: number,
    seconds: number,
    isClear: Surroundings["isClear"],
    enemies: readonly Enemy[],
  ) {
    for (const { placed } of enemies) {
      const eyes = eyesOf(placed);
      const distance = eyes.distanceTo(at);
      const state = this.stateOf(placed);
      const heading = Math.atan2(eyes.x - at.x, eyes.z - at.z);
      const isBehind = Math.abs(turnBetween(state.yaw, heading)) > Math.PI / 2;
      if (distance > radius || isBehind || !isClear(eyes, at)) continue;
      state.blindFor = seconds * (1 - (distance / radius) * 0.5);
    }
  }

  /** Whom they shoot at, and whether they see anything at all. */
  describe(id: string) {
    const state = this.states.get(id);
    return {
      target: state?.target ?? null,
      isBlind: (state?.blindFor ?? 0) > 0,
    };
  }

  /** `metresPerPixel` is only set for the view from above. */
  draw(metresPerPixel: number | null, enemies: readonly Enemy[]) {
    let markers = 0;
    if (metresPerPixel !== null) {
      const matrix = new Matrix4();
      const size = new Vector3().setScalar(Math.max(metresPerPixel * 13, 0.6));
      for (const { placed, mesh } of enemies) {
        if (markers >= MAX_ENEMIES) break;
        const at = new Vector3(...placed.at).addScaledVector(UP, 2);
        matrix.compose(at, mesh.quaternion, size);
        this.markers.setMatrixAt(markers++, matrix);
      }
    }
    showMany(this.markers, markers);
  }

  clear() {
    this.states.clear();
  }

  dispose() {
    this.clear();
    disposeMany(this.markers);
  }
}
