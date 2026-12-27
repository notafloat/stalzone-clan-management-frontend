import { ConeGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from "three";
import type { Person, Pose } from "@/lib/map3d/field";
import { Soldier } from "./soldier";
import { colourOf } from "./tools";
import { HEIGHTS } from "./walker";

export const ME_COLOUR = "#ffffff";

/** Positions come ten times a second, and the figures glide between them. */
const CATCH_UP_PER_SECOND = 12;
/** Further than this it was a jump over the map, not a step. */
const TELEPORT_METRES = 12;
/** On the screen when seen from above, in pixels. */
const MARKER_PIXELS = 13;

/** How fast it goes is taken from its way, and smoothed. */
const SPEED_CATCH_UP = 9;

const arrow = new ConeGeometry(0.75, 2, 3)
  .rotateX(-Math.PI / 2)
  .scale(1, 0.2, 1);

export class Figure {
  readonly group = new Group();
  readonly position = new Vector3();
  private readonly soldier: Soldier;
  private readonly marker: Mesh;
  private readonly markerMaterial: MeshBasicMaterial;
  private readonly target = new Vector3();
  private readonly velocity = new Vector3();
  private yaw = 0;
  private hasPose = false;
  pose: Pose | null = null;

  /** The clothes may have another colour than the arrow. */
  constructor(
    readonly colour: string,
    clothes = colour,
  ) {
    this.soldier = new Soldier(clothes);
    this.markerMaterial = new MeshBasicMaterial({
      color: colour,
      depthTest: false,
      transparent: true,
    });
    this.marker = new Mesh(arrow, this.markerMaterial);
    this.marker.renderOrder = 8;
    this.group.add(this.soldier.group, this.marker);
    this.group.visible = false;
  }

  /** Null while they aren't on the map, in a recording. */
  setPose(pose: Pose | null) {
    this.pose = pose;
    if (!pose) return;
    this.target.set(...pose.at);
    if (
      !this.hasPose ||
      this.target.distanceTo(this.position) > TELEPORT_METRES
    ) {
      this.position.copy(this.target);
      this.yaw = pose.yaw;
      this.velocity.set(0, 0, 0);
    }
    this.hasPose = true;
  }

  /**
   * `metresPerPixel` is only set for the view from above: there it is an arrow of one size.
   * With `isExact` it already is known where they are at every moment.
   */
  update(seconds: number, metresPerPixel: number | null, isExact = false) {
    const { pose } = this;
    if (!pose) return;
    const share = isExact ? 1 : 1 - Math.exp(-CATCH_UP_PER_SECOND * seconds);
    const before = this.position.clone();
    this.position.lerp(this.target, share);
    if (seconds > 0) {
      const now = this.position.clone().sub(before).divideScalar(seconds);
      const catchUp = 1 - Math.exp(-SPEED_CATCH_UP * seconds);
      this.velocity.lerp(now, catchUp);
    }
    const turn = Math.atan2(
      Math.sin(pose.yaw - this.yaw),
      Math.cos(pose.yaw - this.yaw),
    );
    this.yaw += turn * share;

    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;
    const isAbove = metresPerPixel !== null;
    this.marker.visible = isAbove || pose.isAway;
    this.soldier.group.visible = !isAbove && !pose.isAway;
    if (isAbove) {
      this.marker.position.y = 2;
      this.marker.scale.setScalar(
        Math.max(metresPerPixel * MARKER_PIXELS, 0.6),
      );
    } else {
      this.marker.position.y = 0;
      this.marker.scale.setScalar(0.6);
    }
    if (!this.soldier.group.visible) return;
    const { stance, move = null, arms = null, pitch } = pose;
    const { x, y, z } = this.velocity;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    this.soldier.update(seconds, {
      stance,
      move,
      arms,
      pitch,
      ahead: -x * sin - z * cos,
      right: x * cos - z * sin,
      rise: y,
    });
  }

  get labelHeight() {
    return this.pose && !this.pose.isAway
      ? HEIGHTS[this.pose.stance].body + 0.35
      : 0.8;
  }

  dispose() {
    this.soldier.dispose();
    this.markerMaterial.dispose();
  }
}

type Known = { person: Person; figure: Figure };

/** The others who are on the map. */
export class People {
  readonly group = new Group();
  private readonly known = new Map<string, Known>();

  get all() {
    return [...this.known.values()];
  }

  add(person: Person) {
    this.remove(person.id);
    const figure = new Figure(colourOf(person.number));
    if (person.pose) figure.setPose(person.pose);
    this.group.add(figure.group);
    this.known.set(person.id, { person, figure });
  }

  setPose(id: string, pose: Pose | null) {
    this.known.get(id)?.figure.setPose(pose);
  }

  find(id: string) {
    return this.known.get(id)?.figure ?? null;
  }

  remove(id: string) {
    const known = this.known.get(id);
    if (!known) return;
    this.group.remove(known.figure.group);
    known.figure.dispose();
    this.known.delete(id);
  }

  clear() {
    for (const id of [...this.known.keys()]) this.remove(id);
  }
}
