import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  NearestFilter,
  PerspectiveCamera,
  Vector3,
  WebGLRenderTarget,
  type Object3D,
  type Scene,
  type WebGLRenderer,
} from "three";
import type { Placed } from "@/lib/map3d/field";
import { ENEMY_COLOUR, eyesOf, UP_DOWN_DEGREES } from "./enemies";
import type { MapUniforms } from "./materials";
import { DistancePass } from "./sight";

/** One picture has the views of all enemies, in rows. Few of them get larger ones. */
const FEW = { rows: 2, size: 1024 };
const MANY = { rows: 5, size: 640 };
/** Each one draws the map again, so there is time between them. Seconds. */
const EVERY_SECONDS = 0.05;
/** While the map loads, walls change all the time. */
const WAIT_FOR_MAP = 1.5;
/** Metres of the lines that show from where and how wide they look. */
const EDGE_METRES = 8;

export type Viewing = {
  /** Radians. */
  sector: number;
  /** Metres. */
  range: number;
  scene: Scene;
  /** Shows only what stops a look from there while it is drawn. */
  withOnlyBlocking: (
    from: Vector3,
    render: (blocking: Object3D[]) => void,
  ) => void;
  /** Metres until something is in the way. */
  clearMetres: (from: Vector3, way: Vector3, most: number) => number;
};

type View = {
  slot: number;
  key: string;
  /** When it has to be drawn again, in seconds of the page's clock. */
  redoAt: number | null;
  edges: LineSegments | null;
};

/**
 * What the enemies see, straight from their heads. For each of them the map is drawn from there as
 * distances, and then its shader checks every point of it against all of those.
 */
export class EnemyViews {
  /** The edges of what they see. */
  readonly group = new Group();
  private readonly views = new Map<string, View>();
  private readonly pass = new DistancePass();
  private readonly camera = new PerspectiveCamera(UP_DOWN_DEGREES, 1, 0.05, 1);
  private readonly material = new LineBasicMaterial({ color: ENEMY_COLOUR });
  private layout = FEW;
  private target: WebGLRenderTarget | null = null;
  private drawnAt = 0;

  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly uniforms: MapUniforms,
    /** For weak devices. */
    private readonly isSmall: boolean,
  ) {}

  /** Something that stops looks is different now. */
  redo(now: number, isMapLoading: boolean) {
    const at = now + (isMapLoading ? WAIT_FOR_MAP : 0);
    for (const view of this.views.values()) view.redoAt = at;
  }

  /** Forgets the enemies that are gone, also while no view is shown. */
  prune(enemies: readonly Placed[]) {
    const ids = new Set(enemies.map(({ id }) => id));
    for (const [id, view] of this.views) {
      if (ids.has(id)) continue;
      this.blank(view);
      this.views.delete(id);
    }
    const slots = [...this.views.values()].map(({ slot }) => slot);
    this.uniforms.uWatchCount.value = Math.max(-1, ...slots) + 1;
  }

  get hasAny() {
    return this.uniforms.uWatchCount.value > 0;
  }

  /** At most one view at a time. Returns whether there is something new to show. */
  update(now: number, enemies: readonly Placed[], viewing: Viewing) {
    this.makeRoom(enemies.length);
    const { sector, range } = viewing;
    const waiting: { placed: Placed; view: View }[] = [];
    for (const placed of enemies) {
      const { id, kind, at, turn } = placed;
      const key = JSON.stringify([kind, at, turn, sector, range]);
      let view = this.views.get(id);
      if (!view) {
        view = { slot: this.freeSlot(), key: "", redoAt: now, edges: null };
        this.views.set(id, view);
      }
      if (view.key !== key) {
        this.blank(view);
        view.key = key;
        view.redoAt = now;
      }
      if (view.redoAt !== null && view.redoAt <= now) {
        waiting.push({ placed, view });
      }
    }
    if (waiting.length === 0 || now - this.drawnAt < EVERY_SECONDS) {
      return false;
    }
    // Those that aren't seen at all yet come first.
    const next = waiting.find(({ view }) => !view.edges) ?? waiting[0];
    this.drawnAt = now;
    next.view.redoAt = null;
    this.draw(next.view, next.placed, viewing);
    this.uniforms.uWatchCount.value = Math.max(
      this.uniforms.uWatchCount.value,
      next.view.slot + 1,
    );
    return true;
  }

  private freeSlot() {
    const taken = new Set([...this.views.values()].map(({ slot }) => slot));
    let slot = 0;
    while (taken.has(slot)) slot++;
    return slot;
  }

  private makeRoom(count: number) {
    const layout = count > FEW.rows ** 2 ? MANY : FEW;
    // Once it is the larger one it stays: they would only be drawn again.
    if (this.target && (layout === this.layout || layout === FEW)) return;
    this.layout = layout;
    this.target?.dispose();
    const size = layout.rows * this.tileSize;
    this.target = new WebGLRenderTarget(size, size, {
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      generateMipmaps: false,
    });
    this.target.scissorTest = true;
    this.uniforms.uWatch.value = this.target.texture;
    this.uniforms.uWatchRows.value = layout.rows;
    for (const view of this.views.values()) {
      this.blank(view);
      view.redoAt = 0;
    }
  }

  private get tileSize() {
    return this.isSmall ? this.layout.size / 2 : this.layout.size;
  }

  private draw(view: View, placed: Placed, viewing: Viewing) {
    const { renderer, camera, target, tileSize } = this;
    if (!target) return;
    const { sector, range, scene } = viewing;
    const eyes = eyesOf(placed);
    const way = new Vector3(-Math.sin(placed.turn), 0, -Math.cos(placed.turn));
    const across = Math.tan(sector / 2);
    camera.far = range;
    camera.aspect = across / Math.tan(MathUtils.degToRad(UP_DOWN_DEGREES / 2));
    camera.updateProjectionMatrix();
    camera.position.copy(eyes);
    camera.lookAt(eyes.clone().add(way));

    const { rows } = this.layout;
    const x = (view.slot % rows) * tileSize;
    const y = Math.floor(view.slot / rows) * tileSize;
    target.viewport.set(x, y, tileSize, tileSize);
    target.scissor.set(x, y, tileSize, tileSize);
    const render = () => {
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(before);
    };
    viewing.withOnlyBlocking(eyes, (blocking) =>
      this.pass.draw(scene, blocking, eyes, range, render),
    );

    const { uWatchAt, uWatchWay, uWatchFar } = this.uniforms;
    uWatchAt.value[view.slot].set(eyes.x, eyes.y, eyes.z, 1);
    uWatchWay.value[view.slot].set(way.x, way.z, across);
    uWatchFar.value = range;
    this.drawEdges(view, eyes, placed.turn, viewing);
  }

  private drawEdges(view: View, eyes: Vector3, turn: number, viewing: Viewing) {
    this.dropEdges(view);
    const points = [-1, 1].flatMap((side) => {
      const angle = turn + (side * viewing.sector) / 2;
      const way = new Vector3(-Math.sin(angle), 0, -Math.cos(angle));
      const most = Math.min(EDGE_METRES, viewing.range);
      const metres = viewing.clearMetres(eyes, way, most);
      return [eyes, eyes.clone().addScaledVector(way, metres)];
    });
    const positions = points.flatMap((point) => point.toArray());
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    view.edges = new LineSegments(geometry, this.material);
    view.edges.renderOrder = 7;
    this.group.add(view.edges);
  }

  /** From above through leaves and roofs, elsewhere only what isn't hidden. */
  show(isShown: boolean, isTop: boolean) {
    this.group.visible = isShown;
    if (this.material.depthTest === !isTop) return;
    this.material.depthTest = !isTop;
    this.material.needsUpdate = true;
  }

  private blank(view: View) {
    this.uniforms.uWatchAt.value[view.slot].w = 0;
    this.dropEdges(view);
  }

  private dropEdges(view: View) {
    if (!view.edges) return;
    this.group.remove(view.edges);
    view.edges.geometry.dispose();
    view.edges = null;
  }

  dispose() {
    for (const view of this.views.values()) this.dropEdges(view);
    this.views.clear();
    this.target?.dispose();
    this.material.dispose();
    this.pass.dispose();
  }
}
