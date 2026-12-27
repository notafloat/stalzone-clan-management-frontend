import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  DataArrayTexture,
  DoubleSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  Quaternion,
  Ray,
  RepeatWrapping,
  Sphere,
  SRGBColorSpace,
  Texture,
  Vector3,
  type WebGLRenderer,
} from "three";
import { MeshBVH } from "three-mesh-bvh";
import {
  mapFilePath,
  type MapManifest,
  type PartKind,
  type TileInfo,
} from "@/lib/map3d/manifest";
import type {
  LoadedPart,
  LoaderRequest,
  LoaderResponse,
} from "./loader.worker";
import {
  createMaterials,
  createUniforms,
  type MapMaterials,
  type MapUniforms,
} from "./materials";
import { createShape } from "./shape";

/** Something that stops players, grenades and looks. */
export type Collider = {
  /** Glass and grates stop players, but not looks, and what is soft does the opposite. */
  kind: PartKind;
  bvh: MeshBVH;
  matrix: Matrix4;
  inverse: Matrix4;
  /** In the world. */
  box: Box3;
};

export type Hit = { point: Vector3; normal: Vector3; distance: number };

type Level = { meshes: Mesh[]; colliders: Collider[] };
type LevelName = "full" | "light";
type Tile = {
  info: TileInfo;
  box: Box3;
  levels: Partial<Record<LevelName, Level>>;
  loading: Set<LevelName>;
};

const MAX_REQUESTS = 4;
/** A tile stays in full a little longer than it takes to load, or it would come and go. */
const KEEP_FACTOR = 1.35;
const RETRY_AFTER_MS = 5000;
/** Nobody walks before the tiles this close are here in full. */
const UNDERFOOT_METRES = 3;

const localRay = new Ray();
const localPoint = new Vector3();

export function castRay(
  colliders: Iterable<Collider>,
  ray: Ray,
  far: number,
): Hit | null {
  let nearest: Hit | null = null;
  for (const { bvh, matrix, inverse, box } of colliders) {
    const reach = nearest?.distance ?? far;
    if (!box.containsPoint(ray.origin)) {
      const entry = ray.intersectBox(box, localPoint);
      if (!entry || entry.distanceTo(ray.origin) > reach) continue;
    }
    localRay.copy(ray).applyMatrix4(inverse);
    const hit = bvh.raycastFirst(localRay, DoubleSide);
    if (!hit) continue;
    const point = hit.point.applyMatrix4(matrix);
    const distance = point.distanceTo(ray.origin);
    if (distance > reach) continue;
    const normal = hit.face!.normal.clone().transformDirection(matrix);
    if (normal.dot(ray.direction) > 0) normal.negate();
    nearest = { point, normal, distance };
  }
  return nearest;
}

/** The map itself: which of its tiles are loaded, and in which version. */
export class World {
  readonly group = new Group();
  readonly uniforms: MapUniforms;
  readonly materials: MapMaterials;
  readonly bounds = new Box3();

  /** For the progress bar: how much of the light version is here. */
  loaded = 0;
  readonly total: number;
  /** Full tiles on their way. */
  pending = 0;
  onChange = () => {};
  /** Tiles that have to be there in full, wherever the player is. */
  isNeeded: (box: Box3) => boolean = () => false;
  onError: (status: number) => void = () => {};

  private readonly tiles: Tile[];
  private readonly worker: Worker;
  private readonly waiting = new Map<
    number,
    (response: LoaderResponse) => void
  >();
  private nextId = 1;
  private requests = 0;
  private pausedUntil = 0;
  private isDisposed = false;

  constructor(
    private readonly manifest: MapManifest,
    private readonly renderer: WebGLRenderer,
    /** For weak devices: smaller pictures. */
    private readonly isLight: boolean,
  ) {
    this.uniforms = createUniforms(manifest.unitsPerUv);
    this.materials = createMaterials(this.uniforms);
    this.tiles = manifest.tiles.map((info) => ({
      info,
      box: new Box3(new Vector3(...info.min), new Vector3(...info.max)),
      levels: {},
      loading: new Set(),
    }));
    for (const { box } of this.tiles) this.bounds.union(box);
    this.total = this.tiles.length;

    this.worker = new Worker(new URL("./loader.worker.ts", import.meta.url), {
      type: "module",
    });
    this.worker.addEventListener(
      "message",
      ({ data }: MessageEvent<LoaderResponse>) => {
        this.waiting.get(data.id)?.(data);
        this.waiting.delete(data.id);
      },
    );
  }

  /** The pictures have to be here before anything shows. */
  async loadTextures() {
    const { layers, ground, textureSize } = this.manifest;
    const size = this.isLight ? textureSize / 2 : textureSize;
    const [pixels, picture] = await Promise.all([
      this.ask({
        type: "layers",
        urls: layers.map(({ file }) => this.address(file)),
        size,
      }),
      this.loadGround((this.isLight ? ground.light : ground.full).file),
    ]);
    if (this.isDisposed) return;
    if (pixels.type !== "layers") {
      throw new Error("The map's pictures are not available");
    }

    const array = new DataArrayTexture(
      pixels.pixels,
      size,
      size,
      layers.length,
    );
    array.colorSpace = SRGBColorSpace;
    this.uniforms.uLayers.value = this.prepare(array);
    this.uniforms.uGround.value = this.prepare(picture);
  }

  private prepare<T extends Texture>(texture: T) {
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = Math.min(
      this.isLight ? 2 : 8,
      this.renderer.capabilities.getMaxAnisotropy(),
    );
    texture.needsUpdate = true;
    return texture;
  }

  private async loadGround(file: string) {
    const res = await fetch(this.address(file));
    if (!res.ok) throw new Error(`The ground's picture answered ${res.status}`);
    const image = await createImageBitmap(await res.blob());
    const texture = new Texture(image);
    texture.flipY = false;
    texture.colorSpace = SRGBColorSpace;
    return texture;
  }

  /** A worker has no page address to start from. */
  private address(file: string) {
    return new URL(mapFilePath(file), location.origin).href;
  }

  private ask(
    request: LoaderRequest extends infer R
      ? R extends unknown
        ? Omit<R, "id">
        : never
      : never,
  ) {
    return new Promise<LoaderResponse>((resolve) => {
      const id = this.nextId++;
      this.waiting.set(id, resolve);
      this.worker.postMessage({ ...request, id });
    });
  }

  /**
   * Loads and shows what is needed around `focus`: the light version of everything, and the full
   * one within `radius`.
   */
  update(focus: Vector3, radius: number) {
    const { uLimit, uSeesBeyond, uCentre } = this.uniforms;
    const limit = uSeesBeyond.value ? 0 : uLimit.value;
    const byDistance = this.tiles
      .map((tile) => ({ tile, distance: tile.box.distanceToPoint(focus) }))
      .sort((a, b) => a.distance - b.distance);

    for (const { tile, distance } of byDistance) {
      const { levels, box } = tile;
      const isNear = distance <= radius * KEEP_FACTOR || this.isNeeded(box);
      if (levels.full && !isNear) {
        this.drop(levels.full);
        delete levels.full;
      }
      const shown = isNear ? (levels.full ?? levels.light) : levels.light;
      const isInSight =
        limit === 0 || box.distanceToPoint(uCentre.value) <= limit;
      for (const level of Object.values(levels)) {
        for (const mesh of level.meshes) {
          mesh.visible = level === shown && isInSight;
        }
      }
    }

    if (performance.now() < this.pausedUntil) return;
    const wanted: [Tile, LevelName][] = [
      ...byDistance.map(({ tile }): [Tile, LevelName] => [tile, "light"]),
      ...byDistance
        .filter(
          ({ tile, distance }) => distance <= radius || this.isNeeded(tile.box),
        )
        .map(({ tile }): [Tile, LevelName] => [tile, "full"]),
    ].filter(([tile, name]) => !tile.levels[name]) as [Tile, LevelName][];
    this.pending = wanted.filter(([, name]) => name === "full").length;
    // Where you stand comes first, or you would wait for the other end of the map.
    const underfoot = new Set(
      byDistance
        .filter(({ distance }) => distance <= UNDERFOOT_METRES)
        .map(({ tile }) => tile),
    );
    const isFirst = ([tile, name]: [Tile, LevelName]) =>
      name === "full" && underfoot.has(tile);
    wanted.sort((a, b) => Number(isFirst(b)) - Number(isFirst(a)));
    for (const [tile, name] of wanted) {
      if (this.requests >= MAX_REQUESTS) break;
      if (!tile.loading.has(name)) void this.load(tile, name);
    }
  }

  private async load(tile: Tile, name: LevelName) {
    tile.loading.add(name);
    this.requests++;
    const { file, parts } = tile.info[name];
    const response = await this.ask({
      type: "tile",
      url: this.address(file),
      parts,
    });
    this.requests--;
    tile.loading.delete(name);
    if (this.isDisposed) return;
    if (response.type !== "tile") {
      this.pausedUntil = performance.now() + RETRY_AFTER_MS;
      if (response.type === "error") this.onError(response.status);
      return;
    }
    tile.levels[name] = this.createLevel(tile, response.parts);
    if (name === "light") this.loaded++;
    this.onChange();
  }

  private createLevel({ info, box }: Tile, parts: LoadedPart[]): Level {
    const matrix = new Matrix4().compose(
      new Vector3(...info.origin),
      new Quaternion(),
      new Vector3().setScalar(1 / info.units),
    );
    const inverse = matrix.clone().invert();
    const level: Level = { meshes: [], colliders: [] };
    for (const part of parts) {
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new BufferAttribute(part.position, 4));
      geometry.setAttribute("uv", new BufferAttribute(part.uv, 2));
      geometry.setAttribute(
        "colour",
        new BufferAttribute(part.colour, 4, true),
      );
      const shape = createShape(part.position);
      const bvh = MeshBVH.deserialize(part.bvh, shape, { setIndex: true });
      geometry.setIndex(shape.index);
      geometry.boundingBox = bvh.getBoundingBox(new Box3());
      geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(
        new Sphere(),
      );
      const mesh = new Mesh(
        geometry,
        this.materials.of(info.isGround ? "ground" : part.kind),
      );
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(matrix);
      mesh.visible = false;
      this.group.add(mesh);
      level.meshes.push(mesh);
      if (info.isWater || part.kind === "leaves") continue;
      level.colliders.push({ kind: part.kind, bvh, matrix, inverse, box });
    }
    return level;
  }

  private drop(level: Level) {
    for (const mesh of level.meshes) {
      this.group.remove(mesh);
      mesh.geometry.dispose();
    }
  }

  /** The best version there is of every tile that touches the box. */
  *collidersIn(box: Box3): Generator<Collider> {
    for (const { levels, box: own } of this.tiles) {
      if (!own.intersectsBox(box)) continue;
      yield* (levels.full ?? levels.light)?.colliders ?? [];
    }
  }

  *allColliders(): Generator<Collider> {
    for (const { levels } of this.tiles) {
      yield* (levels.full ?? levels.light)?.colliders ?? [];
    }
  }

  /** Walking on the light version would mean falling through the simplified floors. */
  isReadyAt(point: Vector3, reach = 2) {
    const box = new Box3().setFromCenterAndSize(
      point,
      new Vector3(reach * 2, 400, reach * 2),
    );
    return this.tiles.every(
      ({ levels, box: own }) => levels.full || !own.intersectsBox(box),
    );
  }

  /** Whether nothing simplified is left where `isNeeded` asks for more. */
  get hasAllNeeded() {
    return this.tiles.every(
      ({ levels, box }) => levels.full || !this.isNeeded(box),
    );
  }

  /** Only what stops a look, around a place. The next update shows the usual again. */
  showBlocking(at: Vector3, radius: number) {
    const { glass, cutout } = this.materials;
    for (const { levels, box } of this.tiles) {
      const isNear = box.distanceToPoint(at) <= radius;
      const best = levels.full ?? levels.light;
      for (const level of Object.values(levels)) {
        for (const mesh of level.meshes) {
          mesh.visible =
            isNear &&
            level === best &&
            mesh.material !== glass &&
            mesh.material !== cutout;
        }
      }
    }
  }

  get isEverythingHere() {
    return this.loaded === this.total && this.pending === 0;
  }

  dispose() {
    this.isDisposed = true;
    this.worker.terminate();
    for (const { levels } of this.tiles) {
      for (const level of Object.values(levels)) this.drop(level);
    }
    this.uniforms.uLayers.value?.dispose();
    this.uniforms.uGround.value?.dispose();
    this.materials.dispose();
  }
}
