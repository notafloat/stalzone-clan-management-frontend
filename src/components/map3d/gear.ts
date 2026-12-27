import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Ray,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
  Vector3,
  type Material,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MeshBVH } from "three-mesh-bvh";
import {
  FUSE_SECONDS,
  STRUCTURES,
  structureOf,
  type Box,
  type Placed,
  type StructureKind,
  type Vec3,
} from "@/lib/map3d/field";
import {
  mapFilePath,
  type MapFile,
  type StructureModel,
  type StructureModels,
} from "@/lib/map3d/manifest";
import { castRay, type Collider, type Hit } from "./world";

const UP = new Vector3(0, 1, 0);
const GRENADE_GRAVITY = 16;
const GRENADE_STEP = 1 / 40;
/** The pictures of the game are dark: its light is brighter than the one here. */
const MODEL_LIGHT = 2.2;

type Shape = { geometry: BufferGeometry; solid: MeshBVH };

/** With its shape for collisions: all of it, or only these triangles. */
function prepare(geometry: BufferGeometry, index?: BufferAttribute): Shape {
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const shape = new BufferGeometry();
  shape.setAttribute("position", geometry.getAttribute("position"));
  // The tree puts them in another order, and the drawn ones have to keep theirs.
  shape.setIndex(index ?? geometry.getIndex()!.clone());
  return { geometry, solid: new MeshBVH(shape) };
}

function boxesOf(kind: StructureKind) {
  const boxes: readonly Box[] = structureOf(kind).boxes;
  const geometry = mergeGeometries(
    boxes.map(({ at, size, colour, tilt = 0 }) => {
      const box = new BoxGeometry(...size);
      if (tilt) box.rotateZ(tilt);
      box.translate(...at);
      const { r, g, b } = new Color(colour);
      const count = box.getAttribute("position").count;
      const colours = Array.from({ length: count }, () => [r, g, b]).flat();
      box.setAttribute("color", new Float32BufferAttribute(colours, 3));
      return box;
    }),
  );
  return prepare(geometry);
}

async function fetchMapFile({ file }: MapFile) {
  const response = await fetch(mapFilePath(file));
  if (!response.ok) throw new Error(`The map answered ${response.status}`);
  return response;
}

async function readModel(model: StructureModel) {
  const { body } = await fetchMapFile(model);
  const unpacked = body!.pipeThrough(new DecompressionStream("gzip"));
  const data = await new Response(unpacked).arrayBuffer();
  let at = 0;
  const floats = (count: number) => {
    const values = new Float32Array(data, at, count);
    at += values.byteLength;
    return values;
  };
  const solid: number[] = [];
  let before = 0;
  const parts = model.parts.map((sizes) => {
    const { vertices, indices } = sizes;
    const part = new BufferGeometry();
    for (const [name, size] of [
      ["position", 3],
      ["normal", 3],
      ["uv", 2],
    ] as const) {
      part.setAttribute(
        name,
        new BufferAttribute(floats(vertices * size), size),
      );
    }
    const index = new Uint32Array(data, at, indices);
    part.setIndex(new BufferAttribute(index, 1));
    for (const vertex of index.subarray(0, sizes.solid)) {
      solid.push(before + vertex);
    }
    before += vertices;
    at += indices * 4;
    return part;
  });
  return prepare(
    mergeGeometries(parts, true),
    new BufferAttribute(new Uint32Array(solid), 1),
  );
}

type Look = Shape & { material: Material | Material[] };

/** What the structures look like: plain boxes until the models of the game are here. */
export class StructureLooks {
  private readonly plain = new MeshLambertMaterial({ vertexColors: true });
  private readonly looks = new Map<StructureKind, Look>();
  private readonly pictures = new Map<string, Promise<Texture>>();
  private isDisposed = false;

  async load(models: StructureModels) {
    const kinds = Object.keys(models) as StructureKind[];
    await Promise.all(
      kinds.map(async (kind) => {
        const model = models[kind]!;
        const [shape, material] = await Promise.all([
          readModel(model),
          Promise.all(
            model.parts.map(
              async ({ picture, isCutout }) =>
                new MeshLambertMaterial({
                  map: await this.pictureOf(picture),
                  color: new Color(MODEL_LIGHT, MODEL_LIGHT, MODEL_LIGHT),
                  alphaTest: isCutout ? 0.5 : 0,
                  side: DoubleSide,
                }),
            ),
          ),
        ]);
        this.looks.set(kind, { ...shape, material });
        if (this.isDisposed) this.dispose();
      }),
    );
  }

  /** Several parts share a picture. */
  private pictureOf(picture: MapFile) {
    let texture = this.pictures.get(picture.file);
    if (!texture) {
      texture = fetchMapFile(picture)
        .then((response) => response.blob())
        .then((blob) => createImageBitmap(blob))
        .then((image) => {
          const map = new Texture(image);
          map.flipY = false;
          map.colorSpace = SRGBColorSpace;
          map.wrapS = RepeatWrapping;
          map.wrapT = RepeatWrapping;
          map.anisotropy = 4;
          map.needsUpdate = true;
          return map;
        });
      this.pictures.set(picture.file, texture);
    }
    return texture;
  }

  of(kind: StructureKind): Look {
    let look = this.looks.get(kind);
    if (!look) {
      look = { ...boxesOf(kind), material: this.plain };
      this.looks.set(kind, look);
    }
    return look;
  }

  /** From its middle to the side that is towards the one who puts it up. */
  depthOf(kind: StructureKind) {
    return this.of(kind).geometry.boundingBox!.max.z;
  }

  dispose() {
    this.isDisposed = true;
    this.plain.dispose();
    for (const { geometry, material } of this.looks.values()) {
      geometry.dispose();
      for (const one of [material].flat()) one.dispose();
    }
    for (const picture of this.pictures.values()) {
      picture.then((texture) => texture.dispose()).catch(() => {});
    }
  }
}

type Standing = { placed: Placed; mesh: Mesh; collider: Collider };

/** What has been put up on the map. */
export class Structures {
  readonly group = new Group();
  private readonly standing = new Map<string, Standing>();
  private readonly ghostMaterial = new MeshBasicMaterial({
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  /** Shows where the next one would stand. */
  private readonly ghost = new Mesh<BufferGeometry, MeshBasicMaterial>(
    undefined,
    this.ghostMaterial,
  );

  constructor(private readonly looks: StructureLooks) {
    this.ghost.visible = false;
    this.group.add(this.ghost);
  }

  get all(): Placed[] {
    return [...this.standing.values()].map(({ placed }) => placed);
  }

  add(placed: Placed) {
    this.remove(placed.id);
    const { geometry, solid, material } = this.looks.of(placed.kind);
    const mesh = new Mesh(geometry, material);
    mesh.position.set(...placed.at);
    mesh.quaternion.setFromAxisAngle(UP, placed.turn);
    mesh.updateMatrixWorld();
    const matrix = mesh.matrixWorld.clone();
    this.group.add(mesh);
    this.standing.set(placed.id, {
      placed,
      mesh,
      collider: {
        kind: "solid",
        bvh: solid,
        matrix,
        inverse: matrix.clone().invert(),
        box: geometry.boundingBox!.clone().applyMatrix4(matrix),
      },
    });
  }

  remove(id: string) {
    const standing = this.standing.get(id);
    if (!standing) return;
    this.group.remove(standing.mesh);
    this.standing.delete(id);
  }

  replaceAll(all: readonly Placed[]) {
    for (const id of [...this.standing.keys()]) this.remove(id);
    for (const placed of all) this.add(placed);
  }

  /** After the looks have changed. */
  refresh() {
    this.replaceAll(this.all);
  }

  get colliders(): Collider[] {
    return [...this.standing.values()].map(({ collider }) => collider);
  }

  /** The first one on the way, unless something of the map is before it. */
  find(ray: Ray, far: number) {
    let found: { placed: Placed; distance: number } | null = null;
    for (const { placed, collider } of this.standing.values()) {
      const hit = castRay([collider], ray, found?.distance ?? far);
      if (hit) found = { placed, distance: hit.distance };
    }
    return found?.placed ?? null;
  }

  showGhost(
    kind: StructureKind,
    at: Vector3,
    turn: number,
    isAllowed: boolean,
  ) {
    this.ghost.geometry = this.looks.of(kind).geometry;
    this.ghost.position.copy(at);
    this.ghost.quaternion.setFromAxisAngle(UP, turn);
    this.ghostMaterial.color.set(isAllowed ? "#7dffa1" : "#ff5c5c");
    this.ghost.visible = true;
  }

  hideGhost() {
    this.ghost.visible = false;
  }

  /** Beyond the limit of sight they aren't drawn, as in the game. */
  showWithin(centre: Vector3, limit: number) {
    for (const { mesh } of this.standing.values()) {
      mesh.visible = mesh.position.distanceTo(centre) <= limit;
    }
  }

  dispose() {
    this.ghostMaterial.dispose();
  }
}

export const isStructureKind = (kind: string): kind is StructureKind =>
  STRUCTURES.some(({ id }) => id === kind);

/** Where a thrown grenade is after a time, until it touches something. */
export const flightPoint = (
  from: Vec3,
  velocity: Vec3,
  seconds: number,
  target: Vector3,
) =>
  target.set(
    from[0] + velocity[0] * seconds,
    from[1] + velocity[1] * seconds - (GRENADE_GRAVITY * seconds ** 2) / 2,
    from[2] + velocity[2] * seconds,
  );

export type Flight = { points: Vector3[]; end: Vector3; seconds: number };

export function simulateThrow(
  from: Vector3,
  velocity: Vector3,
  cast: (ray: Ray, far: number) => Hit | null,
): Flight {
  const start = from.toArray();
  const speed = velocity.toArray();
  const points = [from.clone()];
  const ray = new Ray();
  let last = from.clone();
  for (let time = GRENADE_STEP; time <= FUSE_SECONDS; time += GRENADE_STEP) {
    const next = flightPoint(start, speed, time, new Vector3());
    const length = next.distanceTo(last);
    ray.origin.copy(last);
    ray.direction.subVectors(next, last).normalize();
    const hit = cast(ray, length);
    if (hit) {
      // A little off the surface, or what comes out of it would be inside.
      const end = hit.point.addScaledVector(hit.normal, 0.05);
      points.push(end);
      return { points, end, seconds: time };
    }
    points.push(next);
    last = next;
  }
  return { points, end: last, seconds: FUSE_SECONDS };
}

/** A line of the flight, made of thin boxes so that it can be seen on any screen. */
export class FlightLine {
  readonly group = new Group();
  private readonly material: MeshBasicMaterial;
  private readonly geometry = new BoxGeometry(1, 1, 1);
  private readonly pieces: Mesh[] = [];

  constructor(color = "#ffffff") {
    this.material = new MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.8,
      depthTest: false,
    });
  }

  show(points: Vector3[], thickness: number) {
    const step = Math.max(1, Math.ceil(points.length / 60));
    const used = points.filter((_, i) => i % step === 0);
    used.push(points[points.length - 1]);
    for (let i = 0; i < Math.max(used.length - 1, this.pieces.length); i++) {
      const piece = (this.pieces[i] ??= this.createPiece());
      piece.visible = i < used.length - 1;
      if (!piece.visible) continue;
      const from = used[i];
      const to = used[i + 1];
      const length = from.distanceTo(to);
      piece.position.addVectors(from, to).multiplyScalar(0.5);
      piece.scale.set(thickness, thickness, Math.max(length, 0.001));
      if (length > 0) piece.lookAt(to);
    }
    this.group.visible = true;
  }

  hide() {
    this.group.visible = false;
  }

  private createPiece() {
    const piece = new Mesh(this.geometry, this.material);
    piece.renderOrder = 10;
    this.group.add(piece);
    return piece;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}
