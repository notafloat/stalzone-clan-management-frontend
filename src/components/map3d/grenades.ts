import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  GLSL3,
  Mesh,
  MeshLambertMaterial,
  Quaternion,
  RawShaderMaterial,
  Ray,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  fuseOf,
  grenadeOf,
  isRound,
  type GrenadeKind,
  type Throw,
} from "@/lib/map3d/field";
import type { Hit } from "./world";

/**
 * Measured frame by frame on the clips of the game's own guide to grenades:
 * the line it draws before a throw, and the grenade on its way to the ground.
 * https://vk.ru/@stalcraft_official-rukovodstvo-po-granatam-fgfk39
 */
const THROW_SPEED = 25;
const THROW_LIFT = 6;
const GRAVITY = 20;
/** From the eye to the hand: to the right, down and ahead, in metres. */
const HAND = { right: 0.17, down: 0.28, ahead: 0.38 };

/**
 * A round from the launcher under the barrel. The game's item database says when
 * it is armed; what pulls it down is taken to be the same as for a grenade.
 */
const MUZZLE = { right: 0.1, down: 0.13, ahead: 0.62 };
const ARMED_AFTER_SECONDS = 0.25;
/** «ВОГ-25П» goes off in the air, so high over what it touched. */
const JUMP = { metres: 1.2, seconds: 0.25 };

const STEP_SECONDS = 1 / 40;
/** So that what comes out isn't inside the wall or the floor. */
const OFF_SURFACE = 0.05;

type Cast = (ray: Ray, far: number) => Hit | null;

export type Flight = {
  from: Vector3;
  velocity: Vector3;
  points: Vector3[];
  end: Vector3;
  seconds: number;
};

/** To the right and to the top of the screen of who looks that way. */
function sidesOf(look: Vector3) {
  const flat = Math.hypot(look.x, look.z) || 1;
  const right = new Vector3(-look.z / flat, 0, look.x / flat);
  return { right, up: new Vector3().crossVectors(right, look) };
}

/** The way of a grenade to the first thing it touches. `roundSpeed` is for those that are shot. */
export function planFlight(
  kind: GrenadeKind,
  eye: Vector3,
  look: Vector3,
  roundSpeed: number,
  cast: Cast,
): Flight {
  const { right, up } = sidesOf(look);
  const start = isRound(kind) ? MUZZLE : HAND;
  const hand = eye
    .clone()
    .addScaledVector(right, start.right)
    .addScaledVector(up, -start.down)
    .addScaledVector(look, start.ahead);
  // Right at a wall the hand would be on its other side.
  const from = castBetween(eye, hand, cast) ? eye.clone() : hand;

  const speed = isRound(kind) ? roundSpeed : THROW_SPEED;
  const velocity = look.clone().multiplyScalar(speed);
  if (!isRound(kind)) velocity.y += THROW_LIFT;
  const fuse = fuseOf(kind);
  const points = [from.clone()];
  let last = from;
  for (let time = 0; time < fuse; time += STEP_SECONDS) {
    const later = Math.min(time + STEP_SECONDS, fuse);
    const next = from.clone().addScaledVector(velocity, later);
    next.y -= (GRAVITY * later ** 2) / 2;
    const hit = castBetween(last, next, cast);
    if (hit) {
      const share = hit.distance / last.distanceTo(next);
      const end = hit.point.addScaledVector(hit.normal, OFF_SURFACE);
      points.push(end);
      const seconds = time + (later - time) * share;
      const flight = { from, velocity, points, end, seconds };
      return isRound(kind) ? finishRound(kind, flight, cast) : flight;
    }
    points.push(next);
    last = next;
  }
  return { from, velocity, points, end: last, seconds: fuse };
}

function finishRound(kind: GrenadeKind, flight: Flight, cast: Cast): Flight {
  const seconds = Math.max(flight.seconds, ARMED_AFTER_SECONDS);
  if (kind !== "vog-jump") return { ...flight, seconds };
  const { end } = flight;
  const ceiling = cast(new Ray(end.clone(), UP), JUMP.metres + 0.2);
  const rise = Math.min(JUMP.metres, (ceiling?.distance ?? Infinity) / 2);
  return {
    ...flight,
    end: end.clone().addScaledVector(UP, rise),
    seconds: seconds + JUMP.seconds,
  };
}

/** Where the one who threw it had their eyes, and which way they looked. */
export function originOf({ kind, from, velocity }: Throw) {
  const look = new Vector3(...velocity);
  if (!isRound(kind)) look.y -= THROW_LIFT;
  look.normalize();
  const { right, up } = sidesOf(look);
  const start = isRound(kind) ? MUZZLE : HAND;
  const eye = new Vector3(...from)
    .addScaledVector(right, -start.right)
    .addScaledVector(up, start.down)
    .addScaledVector(look, -start.ahead);
  return { eye, look };
}

function castBetween(from: Vector3, to: Vector3, cast: Cast) {
  const direction = new Vector3().subVectors(to, from);
  const length = direction.length();
  return cast(new Ray(from.clone(), direction.normalize()), length);
}

/**
 * Where a thrown grenade is. What pulls it down is taken from where it fell, so
 * that throws recorded with another gravity still end where they did.
 */
export function flightPoint(
  { from, velocity, to, flight }: Throw,
  seconds: number,
  target: Vector3,
) {
  if (flight <= 0) return target.set(...to);
  const share = Math.min(1, seconds / flight);
  const at = (axis: 0 | 1 | 2) => {
    const straight = velocity[axis] * flight;
    const bend = to[axis] - from[axis] - straight;
    return from[axis] + straight * share + bend * share ** 2;
  };
  return target.set(at(0), at(1), at(2));
}

// --- What flies ---

const METAL = "#5d6165";
const SPIN = 7;
const SIDE = new Vector3(1, 0, 0);
const AHEAD = new Vector3(0, 0, -1);
const UP = new Vector3(0, 1, 0);

/** A canister with a metal head and a handle; its label has the colour of the kind. */
const CANISTER = [
  { top: 0.038, bottom: 0.038, height: 0.12, y: 0, colour: "" },
  { top: 0.034, bottom: 0.046, height: 0.05, y: 0.085, colour: METAL },
  { top: 0.042, bottom: 0.042, height: 0.025, y: -0.07, colour: METAL },
  { top: 0.011, bottom: 0.011, height: 0.09, y: 0.15, colour: METAL },
];
/** 40 mm wide, with its tip up. */
const ROUND = [
  { top: 0.02, bottom: 0.02, height: 0.05, y: -0.015, colour: METAL },
  { top: 0.02, bottom: 0.02, height: 0.018, y: 0.019, colour: "" },
  { top: 0.006, bottom: 0.019, height: 0.03, y: 0.043, colour: METAL },
];

export function createGrenade(kind: GrenadeKind) {
  const pieces = (isRound(kind) ? ROUND : CANISTER).map(
    ({ top, bottom, height, y, colour }) => {
      const piece = new CylinderGeometry(top, bottom, height, 10);
      piece.translate(0, y, 0);
      const { r, g, b } = new Color(colour || grenadeOf(kind).colour);
      const { count } = piece.getAttribute("position");
      const colours = Array.from({ length: count }, () => [r, g, b]).flat();
      piece.setAttribute("color", new Float32BufferAttribute(colours, 3));
      return piece;
    },
  );
  const material = new MeshLambertMaterial({
    vertexColors: true,
    // It has to be seen in the shade too.
    emissive: new Color(grenadeOf(kind).colour),
    emissiveIntensity: 0.12,
  });
  return new Mesh(mergeGeometries(pieces), material);
}

/** It turns over on its way. A round flies with its tip ahead. */
export function spinGrenade(mesh: Mesh, thrown: Throw, seconds: number) {
  const { kind, velocity } = thrown;
  if (isRound(kind)) {
    const next = flightPoint(thrown, seconds + 0.02, new Vector3());
    const ahead = next.sub(mesh.position);
    if (ahead.lengthSq() < 1e-6) return;
    mesh.quaternion.setFromUnitVectors(UP, ahead.normalize());
    return;
  }
  const along = new Vector3(velocity[0], 0, velocity[2]);
  if (along.lengthSq() < 0.0001) along.copy(AHEAD);
  mesh.quaternion
    .setFromUnitVectors(AHEAD, along.normalize())
    .multiply(new Quaternion().setFromAxisAngle(SIDE, -1.2 - seconds * SPIN));
}

// --- The line before a throw ---

const LINE_VERTEX = /* glsl */ `
precision highp float;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform vec2 uPixel;
in vec3 position;
in vec3 ahead;
in float side;
in float way;
out float vSide;
out float vWay;
void main() {
  vSide = side;
  vWay = way;
  vec4 here = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec4 there = projectionMatrix * modelViewMatrix * vec4(ahead, 1.0);
  vec2 along = (there.xy / there.w - here.xy / here.w) / uPixel;
  float size = length(along);
  vec2 across = size > 0.0001 ? vec2(-along.y, along.x) / size : vec2(1.0, 0.0);
  // As wide as it is there, but never too thin to be seen.
  float wide = max(0.028 * projectionMatrix[1][1] / uPixel.y / here.w, 1.3);
  here.xy += across * side * wide * uPixel * here.w;
  gl_Position = here;
}`;

const LINE_FRAGMENT = /* glsl */ `
precision highp float;
in float vSide;
in float vWay;
out vec4 outColour;
void main() {
  float soft = 1.0 - smoothstep(0.35, 1.0, abs(vSide));
  outColour = vec4(1.0, 1.0, 1.0, soft * 0.92 * smoothstep(0.8, 3.5, vWay));
}`;

/** The white line that the game shows before a throw: from the hand, where it fades, to the end. */
export class ThrowLine {
  readonly mesh: Mesh<BufferGeometry, RawShaderMaterial>;

  constructor() {
    const material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: LINE_VERTEX,
      fragmentShader: LINE_FRAGMENT,
      uniforms: { uPixel: { value: new Vector2(0.001, 0.001) } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: DoubleSide,
    });
    this.mesh = new Mesh(new BufferGeometry(), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.mesh.visible = false;
  }

  /** The size of the canvas in pixels: the line is never thinner than some of them. */
  show(points: readonly Vector3[], width: number, height: number) {
    const places: number[] = [];
    const nexts: number[] = [];
    const sides: number[] = [];
    const ways: number[] = [];
    const index: number[] = [];
    let way = 0;
    points.forEach((point, i) => {
      const before = points[i - 1] ?? point;
      way += point.distanceTo(before);
      const next = points[i + 1] ?? point.clone().multiplyScalar(2).sub(before);
      for (const side of [-1, 1]) {
        places.push(...point.toArray());
        nexts.push(...next.toArray());
        sides.push(side);
        ways.push(way);
      }
      const a = i * 2;
      if (i > 0) index.push(a - 2, a - 1, a, a, a - 1, a + 1);
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(places, 3));
    geometry.setAttribute("ahead", new Float32BufferAttribute(nexts, 3));
    geometry.setAttribute("side", new Float32BufferAttribute(sides, 1));
    geometry.setAttribute("way", new Float32BufferAttribute(ways, 1));
    geometry.setIndex(index);
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;
    this.mesh.material.uniforms.uPixel.value.set(2 / width, 2 / height);
    this.mesh.visible = true;
  }

  hide() {
    this.mesh.visible = false;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
