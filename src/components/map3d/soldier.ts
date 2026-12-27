import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshLambertMaterial,
  type BufferGeometry,
} from "three";
import type { Arms, Move, Stance } from "@/lib/map3d/field";

// A figure of boxes with joints, that moves as on the clips of the game's own
// article about movement: https://vk.ru/@stalcraft_official-sistema-peredvizheniya

const THIGH = 0.42;
const SHIN = 0.44;
const HIP = THIGH + SHIN;
const TORSO = 0.55;
const UPPER_ARM = 0.29;

/** From its upper end down, as all limbs hang. */
const limb = (width: number, length: number, depth: number) =>
  new BoxGeometry(width, length, depth).translate(0, -length / 2, 0);
const box = (size: [number, number, number], at: [number, number, number]) =>
  new BoxGeometry(...size).translate(...at);

const SHAPES = {
  pelvis: box([0.36, 0.17, 0.23], [0, 0.03, 0]),
  torso: box([0.44, 0.48, 0.26], [0, 0.31, 0]),
  vest: box([0.38, 0.3, 0.1], [0, 0.33, -0.15]),
  pack: box([0.34, 0.38, 0.16], [0, 0.34, 0.2]),
  head: box([0.22, 0.24, 0.24], [0, 0.15, 0]),
  helmet: box([0.27, 0.15, 0.3], [0, 0.23, 0.01]),
  visor: box([0.2, 0.07, 0.03], [0, 0.14, -0.13]),
  thigh: limb(0.17, THIGH, 0.19),
  shin: limb(0.15, SHIN - 0.06, 0.16),
  foot: box([0.15, 0.09, 0.28], [0, -SHIN + 0.045, -0.05]),
  upperArm: limb(0.14, UPPER_ARM, 0.15),
  foreArm: limb(0.12, 0.25, 0.13),
  hand: box([0.09, 0.09, 0.09], [0, -0.29, 0]),
  receiver: box([0.055, 0.09, 0.34], [0, 0, -0.1]),
  barrel: box([0.028, 0.03, 0.42], [0, 0.015, -0.46]),
  magazine: box([0.035, 0.2, 0.07], [0, -0.13, -0.14]),
  stock: box([0.04, 0.09, 0.24], [0, -0.02, 0.18]),
  grenade: new CylinderGeometry(0.035, 0.035, 0.13, 8).translate(0, -0.36, 0),
} satisfies Record<string, BufferGeometry>;

export type BodyState = {
  stance: Stance;
  move: Move | null;
  arms: Arms | null;
  pitch: number;
  /** Metres per second to its front and to its right. */
  ahead: number;
  right: number;
  /** Up and down, for a ladder. */
  rise: number;
};

/** Angles of the joints. A positive one swings a limb to the front. */
type Joints = {
  hip: number;
  /** Lying: 1 on the belly, -1 on the back. */
  lie: number;
  lean: number;
  head: number;
  thighL: number;
  thighR: number;
  shinL: number;
  shinR: number;
  armL: number;
  armR: number;
  elbowL: number;
  elbowR: number;
  /** To the middle of the body. */
  inL: number;
  inR: number;
  gun: number;
};

const STANDING: Joints = {
  hip: HIP,
  lie: 0,
  lean: -0.06,
  head: 0,
  thighL: 0.06,
  thighR: -0.06,
  shinL: -0.05,
  shinR: -0.05,
  armL: 0.75,
  armR: 0.25,
  elbowL: 0.75,
  elbowR: 1.35,
  inL: 0.55,
  inR: 0.25,
  gun: -0.35,
};

const CATCH_UP = 13;
/** Metres of one step of both legs. */
const STRIDE = { walk: 1.5, run: 2.5, crouch: 1.05, prone: 0.9 };

function jointsOf(state: BodyState, phase: number): Joints {
  const { stance, move, arms, pitch, ahead, right } = state;
  const joints = { ...STANDING };
  const speed = Math.hypot(ahead, right);
  const share = Math.min(1, speed / 1.2);
  const swing = Math.sin(phase);
  const lift = Math.cos(phase);
  const isRunning = stance === "stand" && speed > 5.4;
  // Going back, the same step is made the other way round.
  const way = ahead < -0.3 ? -1 : 1;
  joints.head = pitch * 0.6;
  joints.lean += pitch * 0.25;

  if (move === "hang" || move === "climb") {
    const isUp = move === "climb";
    return {
      ...joints,
      lean: isUp ? -0.5 : 0.02,
      head: isUp ? 0.3 : 0.35 + pitch * 0.3,
      thighL: isUp ? 1.6 : 0.05,
      shinL: isUp ? -1.9 : -0.12,
      thighR: isUp ? 0.1 : -0.02,
      shinR: isUp ? -0.5 : -0.2,
      armL: isUp ? 1.7 : 3.0,
      armR: isUp ? 1.7 : 3.0,
      elbowL: isUp ? 0.5 : 0.12,
      elbowR: isUp ? 0.5 : 0.12,
      inL: 0,
      inR: 0,
    };
  }
  if (move === "ladder") {
    return {
      ...joints,
      lean: -0.05,
      head: 0.25,
      thighL: 0.85 + swing * 0.5,
      shinL: -1.2 - swing * 0.35,
      thighR: 0.85 - swing * 0.5,
      shinR: -1.2 + swing * 0.35,
      armL: 2.25 - swing * 0.35,
      armR: 2.25 + swing * 0.35,
      elbowL: 0.5,
      elbowR: 0.5,
      inL: 0.1,
      inR: 0.1,
    };
  }

  if (stance === "prone") {
    const isOnBack = move === "back";
    Object.assign(joints, {
      hip: 0.17,
      lie: isOnBack ? -1 : 1,
      lean: isOnBack ? -0.35 : 0.22,
      head: isOnBack ? -0.35 : 0.75 + pitch * 0.5,
      thighL: isOnBack ? 0.5 + swing * 0.4 * share : lift * 0.35 * share,
      thighR: isOnBack ? 0.5 - swing * 0.4 * share : -lift * 0.35 * share,
      shinL: isOnBack ? -0.9 - swing * 0.4 * share : -0.1,
      shinR: isOnBack ? -0.9 + swing * 0.4 * share : -0.1,
      armL: isOnBack ? 0.8 : 2.5 + swing * 0.35 * share,
      armR: isOnBack ? 0.4 : 2.0 - swing * 0.35 * share,
      elbowL: isOnBack ? 0.6 : 0.3,
      elbowR: isOnBack ? 1.2 : 0.9,
      gun: 0,
    });
  } else if (stance === "crouch") {
    // On one knee, and while moving with bent legs.
    Object.assign(joints, {
      hip: 0.5,
      lean: -0.28 + pitch * 0.25,
      thighL: 1.35 - share * 0.35 + way * swing * 0.55 * share,
      shinL: -1.55 - share * 0.1,
      thighR: 0.2 + share * 0.8 - way * swing * 0.55 * share,
      shinR: -1.75 + share * 0.1,
    });
  } else if (move === "air") {
    Object.assign(joints, {
      lean: -0.2,
      thighL: 0.95,
      shinL: -1.25,
      thighR: 0.15,
      shinR: -0.8,
    });
  } else {
    const wide = isRunning ? 0.95 : 0.52 * share;
    const bend = isRunning ? 1.45 : 0.75 * share;
    Object.assign(joints, {
      hip: HIP - (isRunning ? 0.07 : 0.02) * share + Math.abs(swing) * 0.03,
      lean: (isRunning ? -0.42 : -0.06 - 0.05 * share) + pitch * 0.2,
      thighL: way * swing * wide + (isRunning ? 0.25 : 0.05),
      thighR: -way * swing * wide + (isRunning ? 0.25 : 0.05),
      // The foot is lifted while its leg comes to the front.
      shinL: -0.08 - Math.max(0, way * lift) * bend,
      shinR: -0.08 - Math.max(0, -way * lift) * bend,
    });
    if (isRunning) {
      Object.assign(joints, {
        head: 0.3 + pitch * 0.5,
        armL: 0.7 + swing * 0.18,
        armR: 0.2 + swing * 0.18,
        gun: -0.75,
      });
    }
  }

  if (arms === "gun" && !isRunning) joints.gun = pitch * 0.5 - 0.08;
  if (arms === "aim") {
    Object.assign(joints, {
      armL: joints.armL + 0.5,
      armR: joints.armR + 0.45,
      gun: pitch * 0.75,
    });
  }
  if (arms === "grenade") Object.assign(joints, { armR: 0.55, elbowR: 1.5 });
  if (arms === "cocked") {
    Object.assign(joints, { armR: 2.75, elbowR: 1.0, armL: 1.35, inR: -0.35 });
  }
  return joints;
}

export class Soldier {
  readonly group = new Group();
  private readonly root = new Group();
  private readonly torso = new Group();
  private readonly head = new Group();
  private readonly gun = new Group();
  private readonly legs: { thigh: Group; shin: Group }[] = [];
  private readonly arms: { upper: Group; fore: Group }[] = [];
  private readonly grenade: Mesh;
  private readonly materials: MeshLambertMaterial[];
  private joints: Joints | null = null;
  private phase = 0;

  constructor(colour: string) {
    const lambert = (value: Color | string) =>
      new MeshLambertMaterial({ color: value });
    const main = lambert(colour);
    const dark = lambert(new Color(colour).multiplyScalar(0.35));
    const black = lambert("#24272a");
    this.materials = [main, dark, black];
    const part = (shape: BufferGeometry, material: MeshLambertMaterial) =>
      new Mesh(shape, material);

    const pelvis = part(SHAPES.pelvis, dark);
    this.root.add(pelvis, this.torso);
    this.torso.add(
      part(SHAPES.torso, main),
      part(SHAPES.vest, dark),
      part(SHAPES.pack, dark),
      this.head,
      this.gun,
    );
    this.head.position.y = TORSO;
    this.head.add(
      part(SHAPES.head, dark),
      part(SHAPES.helmet, main),
      part(SHAPES.visor, black),
    );
    for (const side of [-1, 1]) {
      const thigh = new Group();
      const shin = new Group();
      thigh.position.set(side * 0.1, 0, 0);
      shin.position.y = -THIGH;
      shin.add(part(SHAPES.shin, dark), part(SHAPES.foot, black));
      thigh.add(part(SHAPES.thigh, dark), shin);
      this.root.add(thigh);
      this.legs.push({ thigh, shin });

      const upper = new Group();
      const fore = new Group();
      upper.position.set(side * 0.27, TORSO - 0.06, 0);
      upper.rotation.order = "ZXY";
      fore.position.y = -UPPER_ARM;
      fore.add(part(SHAPES.foreArm, dark), part(SHAPES.hand, black));
      upper.add(part(SHAPES.upperArm, main), fore);
      this.torso.add(upper);
      this.arms.push({ upper, fore });
    }
    for (const shape of [
      SHAPES.receiver,
      SHAPES.barrel,
      SHAPES.magazine,
      SHAPES.stock,
    ]) {
      this.gun.add(part(shape, black));
    }
    this.gun.position.set(0.13, 0.33, -0.33);
    this.grenade = part(SHAPES.grenade, black);
    this.arms[1].fore.add(this.grenade);
    this.group.add(this.root);
  }

  update(seconds: number, state: BodyState) {
    const { stance, move, arms, ahead, right, rise } = state;
    const speed = Math.hypot(ahead, right);
    const isRunning = stance === "stand" && speed > 5.4;
    const stride =
      move === "ladder"
        ? 0.66
        : STRIDE[stance === "stand" ? (isRunning ? "run" : "walk") : stance];
    const way = move === "ladder" ? rise : speed;
    this.phase += ((way * seconds) / stride) * Math.PI * 2;

    const next = jointsOf(state, this.phase);
    const share = 1 - Math.exp(-CATCH_UP * seconds);
    this.joints ??= next;
    for (const name of Object.keys(next) as (keyof Joints)[]) {
      this.joints[name] += (next[name] - this.joints[name]) * share;
    }
    const now = this.joints;
    // Lying, the head is where the player is, and the legs are behind it.
    const { lie } = now;
    this.root.position.set(0, now.hip, lie * (TORSO + 0.05));
    this.root.rotation.x = (-lie * Math.PI) / 2;
    this.torso.rotation.x = now.lean;
    this.head.rotation.x = now.head - now.lean;
    const [left, rightLeg] = this.legs;
    left.thigh.rotation.x = now.thighL;
    left.shin.rotation.x = now.shinL;
    rightLeg.thigh.rotation.x = now.thighR;
    rightLeg.shin.rotation.x = now.shinR;
    const [leftArm, rightArm] = this.arms;
    leftArm.upper.rotation.set(now.armL, 0, now.inL);
    leftArm.fore.rotation.x = now.elbowL;
    rightArm.upper.rotation.set(now.armR, 0, -now.inR);
    rightArm.fore.rotation.x = now.elbowR;

    const isHolding = move === "hang" || move === "climb" || move === "ladder";
    const hasGrenade = arms === "grenade" || arms === "cocked";
    this.grenade.visible = hasGrenade && !isHolding;
    // Climbing it hangs on the back.
    this.gun.visible = !hasGrenade;
    if (isHolding) {
      this.gun.position.set(0, 0.34, 0.32);
      this.gun.rotation.set(1.35, 0, 0.5);
    } else {
      const isLying = stance === "prone" && move !== "back";
      const isAimed = arms === "aim";
      this.gun.position.set(
        isAimed ? 0.08 : 0.12,
        isLying ? 0.62 : isAimed ? 0.5 : 0.33,
        isLying ? -0.12 : -0.36,
      );
      const straight = isLying ? Math.PI / 2 : move === "back" ? -1.2 : 0;
      this.gun.rotation.set(
        now.gun - now.lean + straight,
        isRunning ? 0.7 : 0,
        0,
      );
    }
  }

  dispose() {
    for (const material of this.materials) material.dispose();
  }
}
