import {
  BoxGeometry,
  Color,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from "three";

const TRACER = { speed: 320, length: 5 };
const FLASH_SECONDS = 0.05;
const IMPACT_SECONDS = 0.13;
const MAX_SHOTS = 160;

const AHEAD = new Vector3(0, 0, 1);
const TRACER_COLOUR = new Color("#ffe2a8");
const FLASH_COLOUR = new Color("#fff0c2");
const IMPACT_COLOUR = new Color("#ffc27a");

type Shot = { from: Vector3; to: Vector3; length: number; age: number };

/** Many of the same. With a colour it shows through everything. */
export function manyOf(
  geometry: BufferGeometry,
  count: number,
  colour?: string,
) {
  const material = new MeshBasicMaterial({
    color: colour ?? "#ffffff",
    transparent: true,
    depthWrite: false,
    depthTest: !colour,
  });
  const mesh = new InstancedMesh(geometry, material, count);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = colour ? 8 : 6;
  return mesh;
}

export function showMany(mesh: InstancedMesh, count: number) {
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

export function disposeMany(mesh: InstancedMesh) {
  mesh.geometry.dispose();
  (mesh.material as MeshBasicMaterial).dispose();
  mesh.dispose();
}

/** Everybody's shots: a flash, a light on its way, and a spark where it ends. */
export class Tracers {
  readonly group = new Group();
  private shots: Shot[] = [];
  private readonly lines = manyOf(new BoxGeometry(1, 1, 1), MAX_SHOTS);
  private readonly sparks = manyOf(
    new IcosahedronGeometry(1, 0),
    MAX_SHOTS * 2,
  );

  constructor() {
    this.group.add(this.lines, this.sparks);
  }

  get isActive() {
    return this.shots.length > 0;
  }

  add(from: Vector3, to: Vector3) {
    if (this.shots.length >= MAX_SHOTS) return;
    this.shots.push({ from, to, length: from.distanceTo(to), age: 0 });
  }

  update(seconds: number) {
    for (const shot of this.shots) shot.age += seconds;
    this.shots = this.shots.filter(
      ({ age, length }) =>
        age < Math.max(length / TRACER.speed + IMPACT_SECONDS, FLASH_SECONDS),
    );
  }

  /** `metresPerPixel` is only set for the view from above. */
  draw(camera: Vector3, metresPerPixel: number | null) {
    const widthAt = (at: Vector3) =>
      metresPerPixel !== null
        ? metresPerPixel * 2
        : Math.max(0.015, at.distanceTo(camera) * 0.0014);
    const matrix = new Matrix4();
    const turn = new Quaternion();
    const size = new Vector3();
    let lines = 0;
    let sparks = 0;
    const spark = (at: Vector3, radius: number, colour: Color) => {
      size.setScalar(Math.max(radius, widthAt(at) * 1.5));
      this.sparks.setMatrixAt(sparks, matrix.compose(at, turn, size));
      this.sparks.setColorAt(sparks++, colour);
    };
    for (const { from, to, length, age } of this.shots) {
      const direction = to.clone().sub(from).normalize();
      turn.setFromUnitVectors(AHEAD, direction);
      const head = age * TRACER.speed;
      const start = Math.max(head - TRACER.length, 0);
      const end = Math.min(head, length);
      if (end > start) {
        const middle = from
          .clone()
          .addScaledVector(direction, (start + end) / 2);
        const width = widthAt(middle);
        size.set(width, width, end - start);
        this.lines.setMatrixAt(lines, matrix.compose(middle, turn, size));
        this.lines.setColorAt(lines++, TRACER_COLOUR);
      }
      // Right before one's own eyes it would only be in the way.
      const isClose = metresPerPixel === null && from.distanceTo(camera) < 1.5;
      if (age < FLASH_SECONDS && !isClose) {
        spark(from, 0.09 + Math.random() * 0.08, FLASH_COLOUR);
      }
      const since = age - length / TRACER.speed;
      if (since >= 0 && since < IMPACT_SECONDS) {
        spark(to, 0.07 * (1 - since / IMPACT_SECONDS), IMPACT_COLOUR);
      }
    }
    showMany(this.lines, lines);
    showMany(this.sparks, sparks);
  }

  clear() {
    this.shots = [];
  }

  dispose() {
    this.clear();
    disposeMany(this.lines);
    disposeMany(this.sparks);
  }
}
