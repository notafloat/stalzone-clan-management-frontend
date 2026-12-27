import {
  AdditiveBlending,
  Color,
  GLSL3,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  PlaneGeometry,
  RawShaderMaterial,
  RingGeometry,
  SphereGeometry,
  Vector3,
} from "three";
import { grenadeOf, type GrenadeKind, type Throw } from "@/lib/map3d/field";
import { flightPoint } from "./gear";

type Look = {
  count: number;
  /** Of one puff, in metres. */
  size: number;
  opacity: number;
  colours: [string, string];
  /** How high it reaches, of the radius. */
  height: number;
  /** Metres per second. */
  rise: number;
  /** Its colour changes with the height, as in a flame. */
  isFire?: boolean;
  /** Its light adds up. */
  isGlowing?: boolean;
};

const LOOKS: Record<GrenadeKind, Look> = {
  smoke: {
    count: 150,
    size: 4.4,
    opacity: 0.85,
    colours: ["#e4e7e9", "#aab0b5"],
    height: 0.85,
    rise: 0.12,
  },
  napalm: {
    count: 90,
    size: 1.6,
    opacity: 0.6,
    colours: ["#ffc23d", "#d92b00"],
    height: 0.45,
    rise: 1.6,
    isFire: true,
  },
  heal: {
    count: 60,
    size: 2.6,
    opacity: 0.16,
    colours: ["#8dffa0", "#2fae4a"],
    height: 0.5,
    rise: 0.5,
  },
  flash: {
    count: 24,
    size: 5,
    opacity: 0.5,
    colours: ["#ffffff", "#fff3b0"],
    height: 0.4,
    rise: 0,
    isGlowing: true,
  },
  thunder: {
    count: 30,
    size: 3,
    opacity: 0.4,
    colours: ["#d5e4ff", "#6f9cff"],
    height: 0.5,
    rise: 0,
    isGlowing: true,
  },
  stink: {
    count: 60,
    size: 3,
    opacity: 0.22,
    colours: ["#d6df5c", "#8a9422"],
    height: 0.5,
    rise: 0.25,
  },
};
const GROW_SECONDS = 0.9;
const FADE_SECONDS = 1.5;

const VERTEX = /* glsl */ `
precision highp float;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform float uTime;
uniform float uSize;
uniform float uRise;
uniform float uTop;
uniform float uSpread;
in vec3 position;
in vec3 place;
in float seed;
out vec2 vAt;
out float vSeed;
out float vHeight;
void main() {
  vAt = position.xy * 2.0;
  vSeed = seed;
  vec3 centre = place * uSpread;
  float rise = uTop > 0.0 ? mod(centre.y + uTime * uRise * (0.6 + seed), uTop) : 0.0;
  centre.y = rise;
  vHeight = uTop > 0.0 ? rise / uTop : 0.0;
  centre.x += sin(uTime * 0.4 + seed * 40.0) * 0.25;
  centre.z += cos(uTime * 0.3 + seed * 70.0) * 0.25;
  vec4 view = modelViewMatrix * vec4(centre, 1.0);
  float angle = seed * 6.28 + uTime * 0.1 * (seed - 0.5);
  mat2 turn = mat2(cos(angle), -sin(angle), sin(angle), cos(angle));
  view.xy += turn * position.xy * uSize * (0.7 + seed * 0.6);
  gl_Position = projectionMatrix * view;
}`;

const FRAGMENT = /* glsl */ `
precision highp float;
uniform vec3 uFrom;
uniform vec3 uTo;
uniform float uOpacity;
uniform float uFade;
uniform float uFire;
in vec2 vAt;
in float vSeed;
in float vHeight;
out vec4 outColour;
void main() {
  float edge = dot(vAt, vAt);
  if (edge > 1.0) discard;
  float soft = (1.0 - edge) * (1.0 - edge * 0.5);
  float alpha = soft * uOpacity * uFade * mix(1.0, 1.0 - vHeight, uFire);
  vec3 colour = mix(uFrom, uTo, uFire > 0.5 ? vHeight : vSeed);
  outColour = vec4(colour, alpha);
}`;

type Active = {
  thrown: Throw;
  /** Seconds of the page's clock when it was thrown. */
  startedAt: number;
  shell: Mesh;
  cloud: Mesh<InstancedBufferGeometry, RawShaderMaterial> | null;
  ring: Mesh | null;
};

export type EffectLabel = {
  id: string;
  at: Vector3;
  text: string;
  colour: string;
};

/** Grenades in the air, and what comes out of them. */
export class Effects {
  readonly group = new Group();
  private readonly active = new Map<string, Active>();
  private readonly shellGeometry = new SphereGeometry(0.09, 10, 8);
  /** For the flash on the screen of those who look from close by. */
  onBurst: (thrown: Throw) => void = () => {};

  get isActive() {
    return this.active.size > 0;
  }

  add(thrown: Throw, now: number, age = 0) {
    if (this.active.has(thrown.id)) return;
    const { colour } = grenadeOf(thrown.kind);
    const shell = new Mesh(
      this.shellGeometry,
      new MeshBasicMaterial({ color: colour }),
    );
    this.group.add(shell);
    this.active.set(thrown.id, {
      thrown,
      startedAt: now - age,
      shell,
      cloud: null,
      ring: null,
    });
  }

  update(now: number, centre: Vector3, limit: number): EffectLabel[] {
    const labels: EffectLabel[] = [];
    for (const [id, active] of this.active) {
      const { thrown, startedAt, shell } = active;
      const { radius, seconds, label, colour } = grenadeOf(thrown.kind);
      const age = now - startedAt - thrown.flight;
      if (age < 0) {
        const time = now - startedAt;
        flightPoint(thrown.from, thrown.velocity, time, shell.position);
        continue;
      }
      if (age > seconds) {
        this.remove(id);
        continue;
      }
      const at = new Vector3(...thrown.to);
      if (!active.cloud) {
        shell.visible = false;
        active.cloud = createCloud(thrown.kind);
        active.cloud.position.copy(at);
        active.ring = createRing(radius, colour);
        active.ring.position.copy(at);
        active.ring.position.y += 0.12;
        this.group.add(active.cloud, active.ring);
        // Those who come later haven't seen it.
        if (age < 0.3) this.onBurst(thrown);
      }
      const { uniforms } = active.cloud.material;
      uniforms.uTime.value = age;
      const growth = Math.min(1, age / Math.min(GROW_SECONDS, seconds / 3));
      uniforms.uSpread.value = 1 - (1 - growth) ** 3;
      const fading = Math.min(FADE_SECONDS, seconds / 2);
      uniforms.uFade.value = Math.min(1, (seconds - age) / fading, growth * 2);

      const isInSight = at.distanceTo(centre) - radius <= limit;
      active.cloud.visible = isInSight;
      active.ring!.visible = isInSight;
      if (isInSight) {
        labels.push({
          id: `effect-${id}`,
          at: at.setY(at.y + radius * 0.6 + 1),
          text: `${label} · ${Math.ceil(seconds - age)} с`,
          colour,
        });
      }
    }
    return labels;
  }

  private remove(id: string) {
    const active = this.active.get(id);
    if (!active) return;
    const { shell, cloud, ring } = active;
    this.group.remove(shell);
    (shell.material as MeshBasicMaterial).dispose();
    for (const mesh of [cloud, ring]) {
      if (!mesh) continue;
      this.group.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
    }
    this.active.delete(id);
  }

  clear() {
    for (const id of [...this.active.keys()]) this.remove(id);
  }

  dispose() {
    this.clear();
    this.shellGeometry.dispose();
  }
}

/** Puffs that always face the camera, spread over the area the grenade works on. */
function createCloud(kind: GrenadeKind) {
  const { radius } = grenadeOf(kind);
  const look = LOOKS[kind];
  const plane = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.index = plane.index;
  geometry.setAttribute("position", plane.getAttribute("position"));
  const places = new Float32Array(look.count * 3);
  const seeds = new Float32Array(look.count);
  // The puffs' own size stays within the radius, so that the edge is where it is in the game.
  const reach = Math.max(radius - look.size * 0.4, radius * 0.4);
  for (let i = 0; i < look.count; i++) {
    // A sunflower's pattern covers a circle evenly.
    const distance = reach * Math.sqrt((i + 0.5) / look.count);
    const angle = i * 2.39996;
    const dome = Math.sqrt(Math.max(0, 1 - (distance / radius) ** 2));
    places[i * 3] = Math.cos(angle) * distance;
    places[i * 3 + 1] = ((i * 0.618) % 1) * radius * look.height * dome;
    places[i * 3 + 2] = Math.sin(angle) * distance;
    seeds[i] = (i * 0.7548) % 1;
  }
  geometry.setAttribute("place", new InstancedBufferAttribute(places, 3));
  geometry.setAttribute("seed", new InstancedBufferAttribute(seeds, 1));
  geometry.instanceCount = look.count;

  const material = new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uSize: { value: look.size },
      uRise: { value: look.rise },
      uTop: { value: radius * look.height },
      uSpread: { value: 0 },
      uFrom: { value: screenColour(look.colours[0]) },
      uTo: { value: screenColour(look.colours[1]) },
      uOpacity: { value: look.opacity },
      uFade: { value: 1 },
      uFire: { value: look.isFire ? 1 : 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: look.isGlowing ? AdditiveBlending : NormalBlending,
  });
  const cloud = new Mesh(geometry, material);
  cloud.frustumCulled = false;
  cloud.renderOrder = 5;
  return cloud;
}

/** As it is on the screen: this shader doesn't convert colours. */
const screenColour = (colour: string) =>
  new Color().setStyle(colour).convertLinearToSRGB();

function createRing(radius: number, colour: string) {
  const geometry = new RingGeometry(radius - 0.12, radius, 64);
  geometry.rotateX(-Math.PI / 2);
  const ring = new Mesh(
    geometry,
    new MeshBasicMaterial({
      color: colour,
      transparent: true,
      opacity: 0.9,
      // It would sink into a slope otherwise.
      depthTest: false,
    }),
  );
  ring.renderOrder = 6;
  return ring;
}
