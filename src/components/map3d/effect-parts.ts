import {
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  PlaneGeometry,
  RawShaderMaterial,
  RedFormat,
  RepeatWrapping,
  Vector3,
  type IUniform,
} from "three";

/**
 * What the effects of grenades are made of. Each part has two uniforms that
 * change: `uTime`, seconds since it went off, and `uFade`, 1 until the end.
 */
export type Part = Mesh<BufferGeometry, RawShaderMaterial>;

type Colours = readonly [string, string];

/** The same every time, so that all who look see the same. */
const chance = (index: number, salt: number) => {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

/** As it is on the screen: these shaders don't convert colours. */
const screenColour = (colour: string) =>
  new Color().setStyle(colour).convertLinearToSRGB();

const NOISE_SIZE = 128;
let noise: DataTexture | null = null;

/** Clouds in shades of grey that repeat without a seam. */
export function noiseTexture() {
  if (noise) return noise;
  const data = new Uint8Array(NOISE_SIZE ** 2);
  const smooth = (value: number) => value * value * (3 - 2 * value);
  const layer = (x: number, y: number, cells: number) => {
    const column = Math.floor(x * cells);
    const row = Math.floor(y * cells);
    const corner = (dx: number, dy: number) =>
      chance(((column + dx) % cells) + ((row + dy) % cells) * cells, cells);
    const across = smooth(x * cells - column);
    const down = smooth(y * cells - row);
    const top = corner(0, 0) * (1 - across) + corner(1, 0) * across;
    const bottom = corner(0, 1) * (1 - across) + corner(1, 1) * across;
    return top * (1 - down) + bottom * down;
  };
  for (let i = 0; i < data.length; i++) {
    const x = (i % NOISE_SIZE) / NOISE_SIZE;
    const y = Math.floor(i / NOISE_SIZE) / NOISE_SIZE;
    const value =
      layer(x, y, 4) * 0.5 +
      layer(x, y, 8) * 0.27 +
      layer(x, y, 16) * 0.15 +
      layer(x, y, 32) * 0.08;
    data[i] = Math.min(255, Math.max(0, (value - 0.2) * 1.6 * 255));
  }
  noise = new DataTexture(data, NOISE_SIZE, NOISE_SIZE, RedFormat);
  noise.wrapS = RepeatWrapping;
  noise.wrapT = RepeatWrapping;
  noise.magFilter = LinearFilter;
  noise.minFilter = LinearMipmapLinearFilter;
  noise.generateMipmaps = true;
  noise.needsUpdate = true;
  return noise;
}

const HEAD = /* glsl */ `
precision highp float;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform float uTime;
uniform float uFade;
uniform sampler2D uNoise;
uniform vec3 uFrom;
uniform vec3 uTo;
uniform float uOpacity;
`;

function createPart(
  geometry: BufferGeometry,
  [from, to]: Colours,
  opacity: number,
  vertexShader: string,
  fragmentShader: string,
  uniforms: Record<string, IUniform> = {},
): Part {
  const material = new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: HEAD + vertexShader,
    fragmentShader: HEAD + fragmentShader,
    uniforms: {
      uTime: { value: 0 },
      uFade: { value: 1 },
      uNoise: { value: noiseTexture() },
      uFrom: { value: screenColour(from) },
      uTo: { value: screenColour(to) },
      uOpacity: { value: opacity },
      ...uniforms,
    },
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  });
  const part = new Mesh(geometry, material);
  part.frustumCulled = false;
  part.renderOrder = 5;
  return part;
}

/** A square for each instance. */
function instanced(
  count: number,
  attributes: Record<string, { size: number; of: (i: number) => number[] }>,
) {
  const plane = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.index = plane.index;
  geometry.setAttribute("position", plane.getAttribute("position"));
  for (const [name, { size, of }] of Object.entries(attributes)) {
    const values = Array.from({ length: count }, (_, i) => of(i)).flat();
    geometry.setAttribute(
      name,
      new InstancedBufferAttribute(new Float32Array(values), size),
    );
  }
  geometry.instanceCount = count;
  return geometry;
}

// --- Puffs of smoke ---

const PUFF_VERTEX = /* glsl */ `
uniform float uSize;
uniform float uGrow;
uniform float uRise;
in vec3 position;
in vec3 place;
in float seed;
out vec2 vAt;
out float vSeed;
out float vAbove;
out float vNear;
out float vBirth;
void main() {
  vAt = position.xy * 2.0;
  vSeed = seed;
  // They come out of the middle one after another.
  float age = clamp((uTime - seed * uGrow * 0.35) / (uGrow * 0.65), 0.0, 1.0);
  float spread = 1.0 - pow(1.0 - age, 2.4);
  vBirth = smoothstep(0.0, 0.25, age);
  vec3 centre = place * vec3(spread, 0.25 + 0.75 * spread, spread);
  centre.x += sin(uTime * 0.25 + seed * 40.0) * 0.3 * spread;
  centre.z += cos(uTime * 0.21 + seed * 70.0) * 0.3 * spread;
  centre.y += sin(uTime * 0.18 + seed * 90.0) * 0.2 * spread + uRise * uTime;
  float size = uSize * (0.75 + seed * 0.5) * (0.35 + 0.65 * spread);
  vec4 view = modelViewMatrix * vec4(centre, 1.0);
  view.xy += position.xy * size;
  vNear = -view.z;
  vAbove = centre.y + position.y * size;
  gl_Position = projectionMatrix * view;
}`;

const PUFF_FRAGMENT = /* glsl */ `
uniform float uTop;
in vec2 vAt;
in float vSeed;
in float vAbove;
in float vNear;
in float vBirth;
out vec4 outColour;
void main() {
  float edge = dot(vAt, vAt);
  if (edge > 1.0) discard;
  vec2 shift = vec2(vSeed * 7.3, vSeed * 3.1);
  float turn = uTime * 0.012 * (vSeed - 0.5);
  float big = texture(uNoise, vAt * 0.22 + shift + turn).r;
  float small = texture(uNoise, vAt * 0.55 - shift.yx - turn * 2.0).r;
  float body = 1.0 - smoothstep(0.15, 1.0, edge + (0.5 - big) * 0.9);
  float alpha = body * (0.55 + 0.6 * small) * uOpacity * uFade * vBirth;
  // Where it meets the ground there would be a line, and right at the eye a jump.
  alpha *= smoothstep(-0.1, 0.9, vAbove) * smoothstep(0.15, 0.9, vNear);
  float light = clamp(big * 0.75 + small * 0.35 + vAbove / uTop * 0.25 - 0.1, 0.0, 1.0);
  outColour = vec4(mix(uTo, uFrom, light), min(alpha, 1.0));
}`;

export type Puffs = {
  count: number;
  /** Of one of them, in metres. */
  size: number;
  opacity: number;
  colours: Colours;
  /** Seconds until it has its full size. */
  grow: number;
  /** Metres per second. */
  rise?: number;
};

/** A ball of smoke that lies on the ground and is as wide as the grenade works. */
export function createPuffs(radius: number, puffs: Puffs) {
  const { count, size, opacity, colours, grow, rise = 0 } = puffs;
  // The puffs' own size stays within the radius, or the edge would be elsewhere.
  const reach = Math.max(radius - size * 0.4, radius * 0.3);
  const middle = radius * 0.45;
  const geometry = instanced(count, {
    place: {
      size: 3,
      of(i) {
        // A sunflower's pattern covers a circle evenly.
        const distance = reach * Math.sqrt((i + 0.5) / count);
        const angle = i * 2.39996;
        const half = Math.sqrt(1 - (distance / radius) ** 2) * radius * 0.6;
        const low = Math.max(size * 0.22, middle - half);
        const height = low + (middle + half - low) * ((i * 0.618) % 1);
        return [Math.cos(angle) * distance, height, Math.sin(angle) * distance];
      },
    },
    seed: { size: 1, of: (i) => [(i * 0.7548) % 1] },
  });
  return createPart(geometry, colours, opacity, PUFF_VERTEX, PUFF_FRAGMENT, {
    uSize: { value: size },
    uGrow: { value: grow },
    uRise: { value: rise },
    uTop: { value: radius },
  });
}

// --- Fire on the ground ---

const FLAME_VERTEX = /* glsl */ `
uniform float uSize;
in vec3 position;
in vec3 place;
in float seed;
out vec2 vAt;
out float vSeed;
out float vShare;
void main() {
  vAt = position.xy + 0.5;
  // Each one burns down and starts again.
  float cycle = uTime / (0.9 + seed * 0.8) + seed * 5.0;
  vShare = fract(cycle);
  vSeed = fract(seed * 7.0 + floor(cycle) * 0.37);
  float size = uSize * (0.6 + 0.8 * vSeed);
  vec4 view = modelViewMatrix * vec4(place, 1.0);
  view.xy += vec2(position.x, position.y + 0.38) * size;
  gl_Position = projectionMatrix * view;
}`;

const FLAME_FRAGMENT = /* glsl */ `
in vec2 vAt;
in float vSeed;
in float vShare;
out vec4 outColour;
void main() {
  vec2 off = (vAt - vec2(0.5, 0.42)) * vec2(2.0, 1.8);
  float big = texture(uNoise, vAt * 0.28 + vec2(vSeed * 5.0, vSeed - uTime * 0.35)).r;
  float small = texture(uNoise, vAt * 1.3 + vec2(vSeed * 3.0, -uTime * 0.7)).r;
  float body = 1.05 - length(off) + (big - 0.5) * 1.2 + (small - 0.5) * 1.5;
  float life = sin(vShare * 3.14159);
  float alpha = smoothstep(0.35, 0.65, body * (0.55 + 0.45 * life));
  float heat = smoothstep(0.5, 1.0, body);
  outColour = vec4(mix(uTo, uFrom, heat), alpha * life * uOpacity * uFade);
}`;

/** Small fires at these places. */
export function createFlames(
  places: readonly Vector3[],
  {
    size,
    colours,
    opacity,
  }: { size: number; colours: Colours; opacity: number },
) {
  const geometry = instanced(places.length, {
    place: { size: 3, of: (i) => places[i].toArray() },
    seed: { size: 1, of: (i) => [chance(i, 7)] },
  });
  return createPart(geometry, colours, opacity, FLAME_VERTEX, FLAME_FRAGMENT, {
    uSize: { value: size },
  });
}

/** Spread over a circle, the same way every time. */
export const spread = (count: number, radius: number, salt: number) =>
  Array.from({ length: count }, (_, i) => {
    const distance = radius * Math.sqrt(chance(i, salt));
    const angle = chance(i, salt + 1) * Math.PI * 2;
    return new Vector3(
      Math.cos(angle) * distance,
      0,
      Math.sin(angle) * distance,
    );
  });

// --- Thin beams and sparks ---

const STREAK_VERTEX = /* glsl */ `
uniform vec2 uSize;
uniform float uLife;
uniform float uLoops;
uniform float uPull;
in vec3 position;
in vec3 place;
in vec3 motion;
in float seed;
out vec2 vAt;
out float vShare;
void main() {
  vAt = position.xy + 0.5;
  float cycle = uTime / uLife + seed * uLoops;
  float share = uLoops > 0.5 ? fract(cycle) : min(cycle, 1.0);
  vShare = share;
  float time = share * uLife;
  vec3 speed = motion - vec3(0.0, uPull * time, 0.0);
  vec3 centre = place + motion * time - vec3(0.0, uPull * time * time / 2.0, 0.0);
  vec3 middle = (modelViewMatrix * vec4(centre, 1.0)).xyz;
  vec3 along = normalize((modelViewMatrix * vec4(speed, 0.0)).xyz + vec3(0.0, 0.0001, 0.0));
  vec3 across = cross(along, normalize(middle));
  across = length(across) > 0.01 ? normalize(across) : vec3(1.0, 0.0, 0.0);
  float size = 0.6 + seed * 0.8;
  // Not yet or no longer there.
  size *= share >= 1.0 || uTime < 0.0 ? 0.0 : 1.0;
  middle += along * position.y * uSize.y * size + across * position.x * uSize.x * size;
  gl_Position = projectionMatrix * vec4(middle, 1.0);
}`;

const STREAK_FRAGMENT = /* glsl */ `
in vec2 vAt;
in float vShare;
out vec4 outColour;
void main() {
  // Pointed at the tail, as a drop that flies.
  float wide = 0.25 + 0.75 * vAt.y;
  float side = abs(vAt.x - 0.5) * 2.0 / wide;
  float shape = (1.0 - smoothstep(0.3, 1.0, side)) * smoothstep(0.0, 0.5, vAt.y)
    * (1.0 - smoothstep(0.85, 1.0, vAt.y));
  float life = smoothstep(0.0, 0.15, vShare) * (1.0 - smoothstep(0.55, 1.0, vShare));
  outColour = vec4(mix(uTo, uFrom, shape), shape * life * uOpacity * uFade);
}`;

export type Streaks = {
  /** Without places. */
  count?: number;
  /** Across and along, in metres. */
  size: readonly [number, number];
  colours: Colours;
  opacity: number;
  /** Seconds. */
  life: number;
  /** Metres per second. */
  speed: { out: number; up: number };
  /** How strongly they fall. */
  pull?: number;
  /** They start here again and again; otherwise once, out of the middle. */
  places?: readonly Vector3[];
};

export function createStreaks(streaks: Streaks) {
  const { size, colours, opacity, life, speed } = streaks;
  const { pull = 0, places } = streaks;
  const count = places?.length ?? streaks.count ?? 0;
  const placeOf = (i: number) => {
    if (!places) return [0, 0.15, 0];
    const { x, y, z } = places[i];
    return [x, y + size[1] / 2, z];
  };
  const geometry = instanced(count, {
    place: { size: 3, of: placeOf },
    motion: {
      size: 3,
      of(i) {
        const angle = chance(i, 3) * Math.PI * 2;
        const out = speed.out * (0.4 + 0.6 * chance(i, 4));
        const up = speed.up * (0.3 + 0.7 * chance(i, 5));
        return [Math.cos(angle) * out, up, Math.sin(angle) * out];
      },
    },
    seed: { size: 1, of: (i) => [chance(i, 6)] },
  });
  return createPart(
    geometry,
    colours,
    opacity,
    STREAK_VERTEX,
    STREAK_FRAGMENT,
    {
      uSize: { value: size },
      uLife: { value: life },
      uLoops: { value: places ? 1 : 0 },
      uPull: { value: pull },
    },
  );
}

// --- The burst ---

const BURST_VERTEX = /* glsl */ `
uniform float uSize;
uniform float uLife;
in vec3 position;
out vec2 vAt;
void main() {
  vAt = position.xy * 2.0;
  float share = clamp(uTime / uLife, 0.0, 1.0);
  float size = uSize * (0.55 + 0.45 * (1.0 - pow(1.0 - share, 3.0)));
  vec4 view = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  view.xy += position.xy * 2.0 * size * step(share, 0.999);
  // Before the floor it lies on, not half inside it.
  view.z += min(0.4, -view.z * 0.5);
  gl_Position = projectionMatrix * view;
}`;

const BURST_FRAGMENT = /* glsl */ `
uniform float uLife;
in vec2 vAt;
out vec4 outColour;
void main() {
  float share = clamp(uTime / uLife, 0.0, 1.0);
  float away = length(vAt);
  float turn = atan(vAt.y, vAt.x) / 6.28318;
  float rays = texture(uNoise, vec2(turn * 3.0, 0.3)).r;
  float edge = 0.6 + 0.4 * rays;
  float shape = 1.0 - smoothstep(edge * 0.35, edge, away);
  float core = 1.0 - smoothstep(0.0, 0.55, away);
  float life = 1.0 - share * share;
  outColour = vec4(mix(uTo, uFrom, core), shape * life * uOpacity);
}`;

/** Light for a moment. */
export function createBurst(look: {
  size: number;
  life: number;
  colours: Colours;
}) {
  return createPart(
    new PlaneGeometry(1, 1),
    look.colours,
    0.97,
    BURST_VERTEX,
    BURST_FRAGMENT,
    { uSize: { value: look.size }, uLife: { value: look.life } },
  );
}
