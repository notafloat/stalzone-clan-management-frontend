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
  stanceOfEnemy,
  STRUCTURES,
  structureOf,
  type Box,
  type Placed,
  type StructureKind,
} from "@/lib/map3d/field";
import {
  mapFilePath,
  type MapFile,
  type StructureModel,
  type StructureModels,
} from "@/lib/map3d/manifest";
import { castRay, type Collider } from "./world";

const UP = new Vector3(0, 1, 0);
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
  // A box has six sides of two triangles, in the order of the list.
  const solid = Array.from(geometry.getIndex()!.array).filter(
    (_, i) => !boxes[Math.floor(i / 36)].isAir,
  );
  return prepare(geometry, new BufferAttribute(new Uint32Array(solid), 1));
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

/** Of the boxes an enemy is made of. */
const HEAD_BOX = 3;
/** How far past the middle of an enemy one may point. */
const ENEMY_REACH = 0.4;

type Standing = { placed: Placed; mesh: Mesh; collider: Collider };

/** What has been put up on the map. */
export class Structures {
  readonly group = new Group();
  private readonly standing = new Map<string, Standing>();
  /** Taken in hand to be put elsewhere: until then it is nowhere. */
  private lifted: string | null = null;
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

  lift(id: string | null) {
    this.lifted = id;
  }

  private get present() {
    return [...this.standing.values()].filter(
      ({ placed }) => placed.id !== this.lifted,
    );
  }

  /** With what is in hand, as it still counts and is saved. */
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
    return this.present.map(({ collider }) => collider);
  }

  /** Those that stop looks and bullets: nobody hides behind an enemy. */
  get covers(): Collider[] {
    return this.present
      .filter(({ placed }) => !stanceOfEnemy(placed.kind))
      .map(({ collider }) => collider);
  }

  get enemies() {
    return this.present.filter(({ placed }) => stanceOfEnemy(placed.kind));
  }

  /** The first one on the way, unless something of the map is before it. */
  find(ray: Ray, far: number) {
    let found: { placed: Placed; distance: number } | null = null;
    for (const { placed, collider } of this.present) {
      const hit = castRay([collider], ray, found?.distance ?? far);
      if (hit) found = { placed, distance: hit.distance };
      else if (stanceOfEnemy(placed.kind)) {
        // Between the legs or past an elbow it is them all the same.
        const { min, max } = collider.box;
        const middle = collider.box.getCenter(new Vector3());
        const near = new Vector3();
        const off = ray.distanceSqToSegment(
          middle.clone().setY(min.y),
          middle.clone().setY(max.y),
          near,
        );
        const distance = near.distanceTo(ray.origin);
        const isFirst = distance < (found?.distance ?? far);
        if (off < ENEMY_REACH ** 2 && isFirst) found = { placed, distance };
      }
    }
    return found?.placed ?? null;
  }

  /** The first enemy a bullet goes into, the way they are turned now. */
  hitEnemy(ray: Ray, far: number) {
    let first: { placed: Placed; point: Vector3; isHead: boolean } | null =
      null;
    let reach = far;
    for (const { placed, mesh, collider } of this.enemies) {
      mesh.updateMatrixWorld();
      const matrix = mesh.matrixWorld;
      const inverse = matrix.clone().invert();
      const box = mesh.geometry.boundingBox!.clone().applyMatrix4(matrix);
      const hit = castRay([{ ...collider, matrix, inverse, box }], ray, reach);
      if (!hit) continue;
      reach = hit.distance;
      const boxes: readonly Box[] = structureOf(placed.kind).boxes;
      const head = boxes[HEAD_BOX];
      const place = hit.point.clone().applyMatrix4(inverse);
      const isHead = place
        .toArray()
        .every((at, i) => Math.abs(at - head.at[i]) <= head.size[i] / 2 + 0.01);
      first = { placed, point: hit.point, isHead };
    }
    return first;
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
    for (const { placed, mesh } of this.standing.values()) {
      const isHere = placed.id !== this.lifted;
      mesh.visible = isHere && mesh.position.distanceTo(centre) <= limit;
    }
  }

  dispose() {
    this.ghostMaterial.dispose();
  }
}

export const isStructureKind = (kind: string): kind is StructureKind =>
  STRUCTURES.some(({ id }) => id === kind);

/** A line made of thin boxes, so that it can be seen on any screen. */
export class PathLine {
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
