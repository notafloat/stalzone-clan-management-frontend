import {
  BoxGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
  type Quaternion,
  type WebGLRenderer,
} from "three";
import type { GrenadeKind } from "@/lib/map3d/field";
import { scopeOf, type ScopeId } from "@/lib/map3d/weapons";
import { createGrenade } from "./grenades";
import { isThrown, THROW, type Hands } from "./hands";
import type { Grips } from "./parkour";

/** Their own angle of view, so that a wide one on the map doesn't stretch them. */
const FOV = 55;

type Vec = readonly [number, number, number];
/** Where something is and how it is turned. */
type Place = readonly [...at: Vec, ...turn: Vec];
/** Seconds, and the place it has then. */
type Track = readonly (readonly [number, ...Place])[];

const AWAY: Place = [-0.12, -0.42, -0.3, 0.5, -0.5, 0];
const IDLE: Place = [0.115, -0.17, -0.43, 0.42, 0.42, 0.1];

// The camera looks along -z; x is to the right. Read from the clips of the guide.
const RIGHT_COCK: Track = [
  [0, ...IDLE],
  [0.4, 0.1, -0.155, -0.42, 0.4, 0.5, 0.25],
  [0.56, 0.13, -0.135, -0.4, 0.2, 0.75, -0.2],
  [0.72, 0.26, -0.12, -0.36, 0.05, 0.95, -0.9],
  [THROW.cock, 0.27, 0.115, -0.32, -0.95, 0.75, -0.4],
];
const LEFT_COCK: Track = [
  [0, ...AWAY],
  [0.22, -0.02, -0.215, -0.42, 0.45, -0.6, 0],
  [0.42, 0.035, -0.17, -0.43, 0.4, -0.65, 0.1],
  [0.6, -0.05, -0.2, -0.41, 0.35, -0.6, 0.1],
  [THROW.cock, -0.1, -0.165, -0.42, 0.55, -0.35, 0.1],
];
const RIGHT_SWING: Track = [
  [0, 0.27, 0.115, -0.32, -0.95, 0.75, -0.4],
  [THROW.release, 0.2, 0.06, -0.52, 0.5, 0.25, 0],
  [0.2, 0.12, -0.2, -0.5, 1.1, 0.2, 0],
  [0.32, 0.08, -0.5, -0.4, 1.3, 0.2, 0],
];
const LEFT_SWING: Track = [
  [0, -0.1, -0.165, -0.42, 0.55, -0.35, 0.1],
  [0.2, -0.08, -0.26, -0.36, 0.7, -0.35, 0],
  [0.32, ...AWAY],
];

const HIP: Place = [0.145, -0.165, -0.34, 0.02, 0.05, 0];
const RUNNING: Place = [0.1, -0.2, -0.32, -0.35, 0.75, 0.25];
const LOWERED: Place = [0.14, -0.55, -0.24, -0.9, 0.25, 0.2];
const SIGHT_HEIGHT = { iron: 0.068, dot: 0.098, tube: 0.1 };
const EYE_TO_SIGHT = -0.27;

const mix = (from: Place, to: Place, share: number) =>
  from.map((value, i) => value + (to[i] - value) * share) as unknown as Place;

function placeAt(track: Track, time: number): Place {
  const next = track.findIndex(([at]) => at > time);
  if (next === 0) return track[0].slice(1) as unknown as Place;
  if (next < 0) return track[track.length - 1].slice(1) as unknown as Place;
  const [start, ...from] = track[next - 1];
  const [end, ...to] = track[next];
  return mix(from, to, MathUtils.smoothstep(time, start, end));
}

function put(object: Object3D, [x, y, z, turnX, turnY, turnZ]: Place) {
  object.position.set(x, y, z);
  object.rotation.set(turnX, turnY, turnZ, "YXZ");
}

const box = (size: Vec, at: Vec) => new BoxGeometry(...size).translate(...at);
const tube = (radius: number, length: number, at: Vec, sides = 12) =>
  new CylinderGeometry(radius, radius, length, sides, 1)
    .rotateX(Math.PI / 2)
    .translate(...at);

export type HandsState = {
  hands: Hands;
  scope: ScopeId;
  /** From 0 to 1. */
  aim: number;
  recoil: number;
  speed: number;
  isRunning: boolean;
  isInAir: boolean;
  /** Where they hold on to the map. */
  grips: Grips | null;
  camera: PerspectiveCamera;
};

/** The arms and what is in them, as the player sees them, drawn over the map. */
export class HandsView {
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.01, 10);
  private readonly materials = {
    sleeve: new MeshLambertMaterial({ color: "#4a5138" }),
    armour: new MeshLambertMaterial({ color: "#363c2b" }),
    glove: new MeshLambertMaterial({ color: "#1d1f1c" }),
    metal: new MeshLambertMaterial({ color: "#2b2e31" }),
    wood: new MeshLambertMaterial({ color: "#1f2123" }),
    glass: new MeshBasicMaterial({
      color: "#7fb6c9",
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    }),
    flash: new MeshBasicMaterial({ color: "#ffe6a6" }),
  };
  private readonly geometries: BufferGeometry[] = [];
  private readonly right = this.createArm(1);
  private readonly left = this.createArm(-1);
  private readonly gun = new Group();
  private readonly magazine: Mesh;
  private readonly launcher = new Group();
  private readonly flash: Mesh;
  private readonly scopes = new Map<string, Group>();
  private grenade: { kind: GrenadeKind; mesh: Mesh } | null = null;
  private walked = 0;
  private run = 0;
  private fallen = 0;

  constructor() {
    const { metal, wood, flash } = this.materials;
    const sun = new DirectionalLight("#ffffff", 2.2);
    sun.position.set(-0.6, 1, 0.5);
    this.scene.add(new HemisphereLight("#e8eef2", "#5d5a50", 2.2), sun);

    const add = (geometry: BufferGeometry, material: Material, to = this.gun) =>
      this.addPart(to, geometry, material);
    add(box([0.036, 0.055, 0.24], [0, 0.005, -0.05]), metal);
    add(box([0.03, 0.018, 0.2], [0, 0.04, -0.05]), metal);
    add(box([0.04, 0.045, 0.17], [0, 0.008, -0.26]), wood);
    add(tube(0.0085, 0.2, [0, 0.012, -0.44]), metal);
    add(tube(0.014, 0.06, [0, 0.012, -0.55]), metal);
    // The front sight between its ears, and the notch before the eye.
    add(box([0.0035, 0.03, 0.004], [0, 0.053, -0.5]), metal);
    add(box([0.004, 0.034, 0.012], [-0.012, 0.045, -0.5]), metal);
    add(box([0.004, 0.034, 0.012], [0.012, 0.045, -0.5]), metal);
    add(box([0.026, 0.014, 0.01], [0, 0.052, -0.15]), metal);
    add(box([0.009, 0.014, 0.01], [-0.0085, 0.062, -0.15]), metal);
    add(box([0.009, 0.014, 0.01], [0.0085, 0.062, -0.15]), metal);
    add(box([0.03, 0.09, 0.04], [0, -0.06, 0.045]), wood);
    add(box([0.034, 0.07, 0.2], [0, -0.01, 0.17]), wood);
    this.magazine = add(box([0.026, 0.15, 0.055], [0, -0.09, -0.085]), wood);
    this.flash = add(box([0.05, 0.05, 0.09], [0, 0.012, -0.61]), flash);
    this.flash.rotation.z = Math.PI / 4;

    add(tube(0.025, 0.17, [0, -0.045, -0.36], 14), metal, this.launcher);
    add(box([0.03, 0.03, 0.09], [0, -0.04, -0.24]), metal, this.launcher);
    this.gun.add(this.launcher);
    this.createScopes();
    this.scene.add(this.gun, this.right, this.left);
  }

  private addPart(to: Group, geometry: BufferGeometry, material: Material) {
    this.geometries.push(geometry);
    const mesh = new Mesh(geometry, material);
    to.add(mesh);
    return mesh;
  }

  /** From the hand back to the elbow, in the blocky armour of the game. */
  private createArm(side: 1 | -1) {
    const arm = new Group();
    const { sleeve, armour, glove } = this.materials;
    this.addPart(arm, box([0.07, 0.062, 0.085], [0, 0, 0]), glove);
    this.addPart(
      arm,
      box([0.018, 0.03, 0.05], [-side * 0.04, 0.012, -0.02]),
      glove,
    );
    this.addPart(arm, box([0.092, 0.088, 0.36], [0, -0.004, 0.22]), sleeve);
    this.addPart(arm, box([0.102, 0.03, 0.17], [0, 0.036, 0.15]), armour);
    this.addPart(
      arm,
      box([0.028, 0.07, 0.13], [side * 0.043, 0, 0.17]),
      armour,
    );
    this.addPart(arm, box([0.1, 0.098, 0.02], [0, -0.004, 0.05]), armour);
    return arm;
  }

  private createScopes() {
    const { metal, glass } = this.materials;
    const rail = box([0.024, 0.02, 0.09], [0, 0.056, -0.05]);
    const dot = new Group();
    this.addPart(dot, rail, metal);
    const y = SIGHT_HEIGHT.dot;
    this.addPart(dot, box([0.05, 0.006, 0.05], [0, y - 0.024, -0.06]), metal);
    this.addPart(dot, box([0.05, 0.004, 0.05], [0, y + 0.022, -0.06]), metal);
    this.addPart(dot, box([0.004, 0.046, 0.05], [-0.024, y, -0.06]), metal);
    this.addPart(dot, box([0.004, 0.046, 0.05], [0.024, y, -0.06]), metal);
    this.addPart(dot, box([0.046, 0.042, 0.001], [0, y, -0.08]), glass);
    const optic = new Group();
    this.addPart(optic, rail.clone(), metal);
    this.addPart(optic, tube(0.015, 0.2, [0, SIGHT_HEIGHT.tube, -0.05]), metal);
    this.addPart(
      optic,
      tube(0.022, 0.06, [0, SIGHT_HEIGHT.tube, -0.17]),
      metal,
    );
    this.addPart(optic, tube(0.019, 0.04, [0, SIGHT_HEIGHT.tube, 0.05]), metal);
    this.scopes.set("dot", dot);
    this.scopes.set("tube", optic);
    this.gun.add(dot, optic);
  }

  render(renderer: WebGLRenderer, state: HandsState, seconds: number) {
    const { grips, hands, camera } = state;
    const isEmpty = hands.held === null && hands.phase !== "swing";
    if (!grips && isEmpty) return;
    this.move(state, seconds);
    if (grips) this.holdOn(grips, camera);
    else this.showHeld(state);
    this.camera.fov = grips ? camera.fov : FOV;
    this.camera.aspect = camera.aspect;
    this.camera.updateProjectionMatrix();
    // They are never inside a wall, however close it is.
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = true;
  }

  private move({ speed, isRunning, isInAir }: HandsState, seconds: number) {
    this.walked += speed * seconds;
    const share = Math.min(1, seconds * 9);
    this.run += (Number(isRunning) - this.run) * share;
    this.fallen += (Number(isInAir) - this.fallen) * share;
  }

  /** What they do while the player walks, with everything in them. */
  private sway({ speed, aim }: HandsState): Vec {
    const step = this.walked * 3.6;
    const size = Math.min(speed / 4, 1.7) * 0.0085 * (1 - aim * 0.85);
    const x = Math.sin(step) * size;
    const y = -Math.abs(Math.cos(step)) * size + this.fallen * 0.03;
    return [x, y, 0];
  }

  private showHeld(state: HandsState) {
    const { hands } = state;
    const { held } = hands;
    const isGrenade = isThrown(held);
    this.gun.visible = held !== null && !isGrenade;
    const { gun, right, left } = this;
    if (isGrenade || held === null) {
      this.scene.add(right, left);
      this.showGrenade(state);
      return;
    }
    this.takeGrenade(null);
    gun.add(right, left);
    right.visible = true;
    left.visible = true;
    this.showGun(state);
  }

  private showGrenade(state: HandsState) {
    const { hands } = state;
    const { phase, time, held } = hands;
    const raised = raisedShare(hands);
    const [swayX, swayY] = this.sway(state);
    let right = IDLE;
    let left = AWAY;
    if (phase === "cock") {
      right = placeAt(RIGHT_COCK, time);
      left = placeAt(LEFT_COCK, time);
    } else if (phase === "cocked") {
      right = placeAt(RIGHT_COCK, THROW.cock);
      left = placeAt(LEFT_COCK, THROW.cock);
    } else if (phase === "swing") {
      right = placeAt(RIGHT_SWING, time);
      left = placeAt(LEFT_SWING, time);
    } else {
      right = mix([0.13, -0.46, -0.38, 0.9, 0.3, 0.6], IDLE, raised);
    }
    put(this.right, right);
    put(this.left, left);
    for (const arm of [this.right, this.left]) {
      arm.visible = true;
      arm.position.x += swayX;
      arm.position.y += swayY - this.run * 0.03;
    }
    const isGone = phase === "swing" && time >= THROW.release;
    this.takeGrenade(isGone || !isThrown(held) ? null : held);
  }

  private takeGrenade(kind: GrenadeKind | null) {
    if (this.grenade?.kind === kind) return;
    if (this.grenade) {
      const { mesh } = this.grenade;
      mesh.removeFromParent();
      mesh.geometry.dispose();
      (mesh.material as Material).dispose();
      this.grenade = null;
    }
    if (!kind) return;
    const mesh = createGrenade(kind);
    mesh.position.set(-0.012, 0.045, -0.045);
    mesh.rotation.set(-0.25, 0, 0.35);
    mesh.scale.setScalar(0.95);
    this.right.add(mesh);
    this.grenade = { kind, mesh };
  }

  private showGun(state: HandsState) {
    const { hands, aim, recoil, scope } = state;
    const held = hands.held as "gun" | GrenadeKind;
    const isLauncher = held !== "gun";
    const { look } = scopeOf(scope);
    this.launcher.visible = isLauncher;
    for (const [name, group] of this.scopes) group.visible = name === look;

    // The launcher is aimed over it, a little lower than through the sights.
    const height = isLauncher ? 0.125 : SIGHT_HEIGHT[look];
    const aimed: Place = [0, -height, EYE_TO_SIGHT, 0, 0, 0];
    const eased = MathUtils.smoothstep(aim, 0, 1);
    let place = mix(mix(HIP, RUNNING, this.run), aimed, eased);
    const loading = hands.phase === "load" ? hands.time / hands.lasts : 0;
    const tilt = Math.sin(Math.min(1, loading) * Math.PI) ** 0.6 || 0;
    place = mix(place, [0.12, -0.17, -0.33, 0.28, 0.2, 0.42], tilt * 0.9);
    place = mix(LOWERED, place, raisedShare(hands));
    put(this.gun, place);
    const [swayX, swayY] = this.sway(state);
    this.gun.position.x += swayX;
    this.gun.position.y += swayY;
    this.gun.position.z += recoil * (0.022 - eased * 0.009);
    this.gun.rotation.x += recoil * 0.02 * (1 - eased * 0.7);
    // In a tube the eye sees only what is in it.
    this.gun.visible = !(look === "tube" && !isLauncher && aim > 0.9);
    this.flash.visible = !isLauncher && recoil > 0.62;

    const bump = (from: number, middle: number, to: number) =>
      MathUtils.smoothstep(loading, from, middle) *
      (1 - MathUtils.smoothstep(loading, middle, to));
    const out = isLauncher ? 0 : bump(0.18, 0.42, 0.68);
    this.magazine.position.y = -out * 0.32;
    put(this.right, [0.004, -0.065, 0.05, 0.62, 0.28, 0]);
    const grip: Place = isLauncher
      ? [-0.02, -0.065, -0.26, 0.45, -0.72, 0.2]
      : [-0.016, -0.03, -0.27, 0.42, -0.72, 0.2];
    const isLoading = MathUtils.smoothstep(loading, 0.02, 0.16);
    const isDone = MathUtils.smoothstep(loading, 0.76, 0.96);
    const busy = loading > 0 ? isLoading * (1 - isDone) : 0;
    const work: Place = isLauncher
      ? [-0.01, -0.07 - bump(0.1, 0.35, 0.6) * 0.2, -0.47, 0.6, -0.6, 0]
      : [-0.012, -0.15 - out * 0.32, -0.075, 0.6, -0.5, 0.1];
    put(this.left, mix(grip, work, busy));
  }

  /** On the edge or the rungs, wherever the player looks meanwhile. */
  private holdOn(grips: Grips, camera: PerspectiveCamera) {
    this.gun.visible = false;
    this.takeGrenade(null);
    this.scene.add(this.right, this.left);
    const back: Quaternion = camera.quaternion.clone().invert();
    const shoulders = new Vector3(0, -0.28, 0);
    for (const [arm, at, side] of [
      [this.left, grips.left, -1],
      [this.right, grips.right, 1],
    ] as const) {
      const hand = at.clone().sub(camera.position);
      const shoulder = shoulders.clone();
      const across = grips.right.clone().sub(grips.left).setY(0).normalize();
      shoulder.addScaledVector(across, side * 0.2);
      const along = shoulder.sub(hand).normalize();
      arm.position.copy(hand.applyQuaternion(back));
      along.applyQuaternion(back);
      arm.quaternion.setFromUnitVectors(BACK, along);
      arm.visible = true;
    }
  }

  dispose() {
    this.takeGrenade(null);
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of Object.values(this.materials)) material.dispose();
  }
}

const BACK = new Vector3(0, 0, 1);

function raisedShare({ phase, time, lasts }: Hands) {
  if (phase === "raise") return MathUtils.smoothstep(time, 0, lasts);
  if (phase === "lower") return 1 - MathUtils.smoothstep(time, 0, 0.2);
  return 1;
}
