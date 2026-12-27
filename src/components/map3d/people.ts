import {
  BoxGeometry,
  Color,
  ConeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Vector3,
} from "three";
import type { Person, Pose } from "@/lib/map3d/field";
import { colourOf } from "./tools";
import { HEIGHTS } from "./walker";

export const ME_COLOUR = "#ffffff";

/** Positions come ten times a second, and the figures glide between them. */
const CATCH_UP_PER_SECOND = 12;
/** Further than this it was a jump over the map, not a step. */
const TELEPORT_METRES = 12;
/** On the screen when seen from above, in pixels. */
const MARKER_PIXELS = 13;

const body = new BoxGeometry(0.5, 0.75, 0.28).translate(0, 1.1, 0);
const legs = new BoxGeometry(0.42, 0.75, 0.24).translate(0, 0.375, 0);
const head = new BoxGeometry(0.26, 0.28, 0.28).translate(0, 1.62, 0);
const gun = new BoxGeometry(0.07, 0.09, 0.8).translate(0.2, 1.25, -0.42);
const arrow = new ConeGeometry(0.75, 2, 3)
  .rotateX(-Math.PI / 2)
  .scale(1, 0.2, 1);

export class Figure {
  readonly group = new Group();
  readonly position = new Vector3();
  private readonly soldier = new Group();
  private readonly marker: Mesh;
  private readonly material: MeshLambertMaterial;
  private readonly markerMaterial: MeshBasicMaterial;
  private readonly target = new Vector3();
  private yaw = 0;
  private hasPose = false;
  pose: Pose | null = null;

  constructor(readonly colour: string) {
    this.material = new MeshLambertMaterial({ color: colour });
    const dark = new MeshLambertMaterial({
      color: new Color(colour).multiplyScalar(0.35),
    });
    this.soldier.add(
      new Mesh(body, this.material),
      new Mesh(legs, dark),
      new Mesh(head, dark),
      new Mesh(gun, dark),
    );
    this.markerMaterial = new MeshBasicMaterial({
      color: colour,
      depthTest: false,
      transparent: true,
    });
    this.marker = new Mesh(arrow, this.markerMaterial);
    this.marker.renderOrder = 8;
    this.group.add(this.soldier, this.marker);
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
    }
    this.hasPose = true;
  }

  /** `metresPerPixel` is only set for the view from above: there it is an arrow of one size. */
  update(seconds: number, metresPerPixel: number | null) {
    const { pose } = this;
    if (!pose) return;
    const share = 1 - Math.exp(-CATCH_UP_PER_SECOND * seconds);
    this.position.lerp(this.target, share);
    const turn = Math.atan2(
      Math.sin(pose.yaw - this.yaw),
      Math.cos(pose.yaw - this.yaw),
    );
    this.yaw += turn * share;

    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;
    const isAbove = metresPerPixel !== null;
    this.marker.visible = isAbove || pose.isAway;
    this.soldier.visible = !isAbove && !pose.isAway;
    if (isAbove) {
      this.marker.position.y = 2;
      this.marker.scale.setScalar(
        Math.max(metresPerPixel * MARKER_PIXELS, 0.6),
      );
    } else {
      this.marker.position.y = 0;
      this.marker.scale.setScalar(0.6);
    }
    const { stance } = pose;
    this.soldier.rotation.x = stance === "prone" ? -Math.PI / 2 : 0;
    this.soldier.position.set(
      0,
      stance === "prone" ? 0.2 : 0,
      stance === "prone" ? 0.9 : 0,
    );
    this.soldier.scale.y =
      stance === "crouch" ? HEIGHTS.crouch.body / HEIGHTS.stand.body : 1;
  }

  get labelHeight() {
    return this.pose && !this.pose.isAway
      ? HEIGHTS[this.pose.stance].body + 0.35
      : 0.8;
  }

  dispose() {
    for (const child of this.soldier.children) {
      ((child as Mesh).material as MeshLambertMaterial).dispose();
    }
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
