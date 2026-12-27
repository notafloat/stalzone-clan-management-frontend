import {
  Color,
  CubeCamera,
  DoubleSide,
  GLSL3,
  NearestFilter,
  RawShaderMaterial,
  Vector3,
  WebGLCubeRenderTarget,
  type Object3D,
  type Scene,
  type WebGLRenderer,
} from "three";
import type { Sector, Stance, Vec3 } from "@/lib/map3d/field";
import { headAt } from "./enemies";
import type { MapUniforms } from "./materials";
import { HEIGHTS } from "./walker";

/** Every point of the map says how far it is from the one who looks. */
const VERTEX = /* glsl */ `
precision highp float;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
in vec3 position;
out vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAGMENT = /* glsl */ `
precision highp float;
uniform vec3 uFrom;
uniform float uFar;
in vec3 vWorld;
out vec4 outColour;
void main() {
  // 24 bits in three colours: not every phone can draw into anything better.
  float share = min(distance(vWorld, uFrom) / uFar, 0.99999);
  vec3 parts = fract(share * vec3(1.0, 255.0, 65025.0));
  parts.xy -= parts.yz / 255.0;
  outColour = vec4(parts, 1.0);
}`;

const NOTHING = new Color(1, 1, 1);

/** Draws the scene as distances from a point. */
export class DistancePass {
  private readonly material = new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uFrom: { value: new Vector3() }, uFar: { value: 1 } },
    side: DoubleSide,
  });

  /** `blocking` is what stops a look. The rest of the scene stays out of it. */
  draw(
    scene: Scene,
    blocking: Object3D[],
    from: Vector3,
    far: number,
    render: () => void,
  ) {
    this.material.uniforms.uFrom.value.copy(from);
    this.material.uniforms.uFar.value = far;
    const hidden = scene.children.filter(
      (child) =>
        child.visible &&
        !("isLight" in child) &&
        !blocking.includes(child as Object3D),
    );
    for (const child of hidden) child.visible = false;
    const { background } = scene;
    scene.background = NOTHING;
    scene.overrideMaterial = this.material;
    render();
    scene.overrideMaterial = null;
    scene.background = background;
    for (const child of hidden) child.visible = true;
  }

  dispose() {
    this.material.dispose();
  }
}

/**
 * What can be seen from one place. The map is drawn from there in all directions, only as
 * distances, and then its shader checks every point of it against that.
 */
export class Sight {
  readonly at = new Vector3();
  stance: Stance = "stand";
  /** Null for whoever can look around. */
  sector: Sector | null = null;
  isOn = false;
  /** Something around has changed since it was drawn. */
  isStale = false;
  private readonly target: WebGLCubeRenderTarget;
  private readonly camera: CubeCamera;
  private readonly pass = new DistancePass();

  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly uniforms: MapUniforms,
    size: number,
  ) {
    this.target = new WebGLCubeRenderTarget(size, {
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      generateMipmaps: false,
    });
    this.camera = new CubeCamera(0.05, 1000, this.target);
  }

  show(at: Vector3, stance: Stance, sector: Sector | null = null) {
    this.at.copy(at);
    this.stance = stance;
    this.sector = sector;
    this.isOn = true;
    this.isStale = true;
  }

  hide() {
    this.isOn = false;
  }

  get eye() {
    if (this.sector) return headAt(this.at, this.stance, this.sector.turn);
    const { x, y, z } = this.at;
    return new Vector3(x, y + HEIGHTS[this.stance].eyes, z);
  }

  get place() {
    const at = this.at.toArray();
    return this.isOn
      ? {
          at: at.map((value) => Math.round(value * 100) / 100) as Vec3,
          stance: this.stance,
          sector: this.sector,
        }
      : null;
  }

  /** `blocking` is what stops a look. The rest of the scene stays out of it. */
  update(scene: Scene, blocking: Object3D[], far: number) {
    this.isStale = false;
    const { eye } = this;
    this.pass.draw(scene, blocking, eye, far, () => {
      this.camera.position.copy(eye);
      this.camera.update(this.renderer, scene);
    });

    this.uniforms.uSightAt.value.copy(eye);
    this.uniforms.uSightFar.value = far;
    const { turn, angle } = this.sector ?? { turn: 0, angle: Math.PI * 2 };
    this.uniforms.uSightSector.value.set(
      -Math.sin(turn),
      -Math.cos(turn),
      // All around, also with what the rounding does to the angle.
      angle > 6.28 ? -2 : Math.cos(angle / 2),
    );
    this.uniforms.uSight.value = this.target.texture;
  }

  dispose() {
    this.target.dispose();
    this.pass.dispose();
  }
}
