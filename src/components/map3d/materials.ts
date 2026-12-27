import {
  Color,
  DoubleSide,
  FrontSide,
  GLSL3,
  RawShaderMaterial,
  Vector3,
  Vector4,
  type CubeTexture,
  type DataArrayTexture,
  type Texture,
} from "three";
import { MAX_ENEMIES } from "@/lib/map3d/field";
import type { PartKind } from "@/lib/map3d/manifest";
import { UP_DOWN_SLOPE } from "./enemies";

/** Where nothing is drawn, and what far things fade into. */
export const SKY = new Color("#a9b4bd");

const VERTEX = /* glsl */ `
precision highp float;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
uniform float uUvScale;
in vec4 position;
in vec2 uv;
in vec4 colour;
out vec3 vWorld;
out vec2 vUv;
out vec4 vColour;
flat out float vLayer;
void main() {
  vec4 world = modelMatrix * vec4(position.xyz, 1.0);
  vWorld = world.xyz;
  vUv = uv * uUvScale;
  // The colours are saved as square roots.
  vColour = vec4(colour.rgb * colour.rgb, colour.a);
  vLayer = position.w;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
precision highp sampler2DArray;
precision highp samplerCube;
uniform vec3 uCamera;
uniform vec3 uSun;
uniform vec3 uSky;
uniform vec3 uCentre;
uniform float uLimit;
uniform float uSeesBeyond;
uniform float uHaze;
uniform float uCut;
uniform samplerCube uSight;
uniform vec3 uSightAt;
uniform float uSightFar;
/** Which way, and the cosine of how far to each side. */
uniform vec3 uSightSector;
#ifdef WATCHED
/** What each enemy sees, as distances, in rows. */
uniform sampler2D uWatch;
uniform float uWatchRows;
uniform int uWatchCount;
/** The last number is zero while there is nothing to go by. */
uniform vec4 uWatchAt[MAX_WATCHING];
/** Which way, and how far to a side at one metre ahead. */
uniform vec3 uWatchWay[MAX_WATCHING];
uniform float uWatchFar;
#endif
#ifdef GROUND
uniform sampler2D uGround;
#else
uniform sampler2DArray uLayers;
#endif
in vec3 vWorld;
in vec2 vUv;
in vec4 vColour;
flat in float vLayer;
out vec4 outColour;

vec3 toScreen(vec3 colour) {
  return mix(
    colour * 12.92,
    1.055 * pow(max(colour, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055,
    step(0.0031308, colour)
  );
}

#ifdef SIGHT
/** Whether nothing is between a point and the one who looks. */
bool isSeen(vec3 point) {
  vec3 look = point - uSightAt;
  float away = length(look);
  vec3 parts = texture(uSight, look).rgb;
  float first = dot(parts, vec3(1.0, 1.0 / 255.0, 1.0 / 65025.0)) * uSightFar;
  return away < first + 0.08 + away * 0.004;
}
#endif

#ifdef WATCHED
bool isWatched(int i, vec3 point) {
  vec3 look = point - uWatchAt[i].xyz;
  vec3 way = uWatchWay[i];
  float ahead = dot(look.xz, way.xy);
  float away = length(look);
  if (ahead < 0.05 || away > uWatchFar) return false;
  float side = look.z * way.x - look.x * way.y;
  vec2 place = vec2(side / way.z, look.y / UP_DOWN_SLOPE) / ahead;
  if (max(abs(place.x), abs(place.y)) > 0.998) return false;
  vec2 tile = vec2(float(i % int(uWatchRows)), float(i / int(uWatchRows)));
  vec3 parts =
    textureLod(uWatch, (tile + place * 0.5 + 0.5) / uWatchRows, 0.0).rgb;
  float first = dot(parts, vec3(1.0, 1.0 / 255.0, 1.0 / 65025.0)) * uWatchFar;
  return away < first + 0.08 + away * 0.004;
}
#endif

void main() {
#ifdef CUT
  if (vWorld.y > uCut) discard;
#endif
#ifdef GROUND
  vec4 texel = texture(uGround, vUv);
#else
  vec4 texel = texture(uLayers, vec3(vUv, vLayer));
#endif
#ifdef CUTOUT
  // Small versions of a picture mix leaves with the gaps between them, and trees would go bare.
  vec2 size = vec2(textureSize(uLayers, 0).xy);
  vec2 across = dFdx(vUv) * size;
  vec2 down = dFdy(vUv) * size;
  float smaller = max(0.5 * log2(max(dot(across, across), dot(down, down))), 0.0);
  if (texel.a * (1.0 + 0.3 * smaller) < 0.5) discard;
#endif
  vec3 normal = cross(dFdx(vWorld), dFdy(vWorld));
  // Far away a triangle can be so thin that it has no direction left.
  float area = length(normal);
  normal = area > 0.0 ? normal / area : vec3(0.0, 1.0, 0.0);
  // Never quite dark: this is for finding the way, not for the mood.
  float light = 0.95 + 0.35 * dot(normal, uSun) + 0.15 * normal.y;
  // At the edges of triangles smoothing may step a little below zero.
  vec3 tint = max(vColour.rgb, vec3(0.0));
#ifdef GROUND
  vec3 shade = tint;
#else
  // On a picture the colours are lighter than they should be. What has none has its own ones.
  vec3 shade = vLayer < 0.5
    ? pow(tint, vec3(0.9))
    : sqrt(tint) * mix(vec3(1.0), sqrt(tint), 0.55);
#endif
  vec3 colour = texel.rgb * shade * light;
  float alpha = 1.0;
#ifdef GLASS
  alpha = vColour.a;
#endif

#ifdef SIGHT
  vec3 fromEye = vWorld - uSightAt;
  if (length(fromEye) < uSightFar) {
    // On a floor somebody can stand, so what counts is their feet and their head.
    bool isFloor = normal.y > 0.5;
    vec2 flatWay = fromEye.xz / max(length(fromEye.xz), 0.001);
    float ahead = dot(fromEye.xz, uSightSector.xy);
    bool isInSector = uSightSector.z < -1.0
      || (dot(flatWay, uSightSector.xy) > uSightSector.z
        && abs(fromEye.y) < ahead * UP_DOWN_SLOPE);
    bool isPlain = isFloor
      ? isSeen(vWorld + vec3(0.0, 0.25, 0.0))
      : dot(normal, fromEye) < 0.0 && isSeen(vWorld + normal * 0.2);
    bool isHeadOnly = isFloor && !isPlain && isSeen(vWorld + vec3(0.0, 1.6, 0.0));
    if (!isInSector) colour *= 0.4;
    else if (isPlain) colour = mix(colour, vec3(0.08, 0.8, 0.22), 0.42);
    else if (isHeadOnly) colour = mix(colour, vec3(1.0, 0.6, 0.02), 0.45);
    else colour *= 0.4;
  }
#endif

#ifdef WATCHED
  bool isStoodOn = normal.y > 0.5;
  bool isInView = false;
  bool isHeadInView = false;
  for (int i = 0; i < uWatchCount && !isInView; i++) {
    if (uWatchAt[i].w < 0.5) continue;
    if (isStoodOn) {
      isInView = isWatched(i, vWorld + vec3(0.0, 0.25, 0.0));
      isHeadInView =
        isHeadInView || isWatched(i, vWorld + vec3(0.0, 1.6, 0.0));
    } else if (dot(normal, vWorld - uWatchAt[i].xyz) < 0.0) {
      isInView = isWatched(i, vWorld + normal * 0.2);
    }
  }
  if (isInView) colour = mix(colour, vec3(1.0, 0.06, 0.03), 0.38);
  else if (isHeadInView) colour = mix(colour, vec3(1.0, 0.6, 0.02), 0.38);
#endif

  float fromCamera = distance(vWorld, uCamera);
  colour = mix(colour, uSky, 1.0 - exp(-fromCamera * uHaze));

  if (uLimit > 0.0) {
    float away = distance(vWorld, uCentre);
    if (uSeesBeyond > 0.5) {
      float isBeyond = step(uLimit, away);
      float grey = dot(colour, vec3(0.3, 0.59, 0.11));
      colour = mix(colour, mix(vec3(grey), vec3(0.25, 0.3, 0.55), 0.45) * 0.75, isBeyond);
      float width = max(fwidth(away) * 1.5, 0.12);
      float line = 1.0 - smoothstep(0.0, width, abs(away - uLimit));
      colour = mix(colour, vec3(1.0, 0.03, 0.35), line * 0.85);
    } else {
      float fade = smoothstep(uLimit * 0.72, uLimit, away);
      colour = mix(colour, uSky, fade);
      alpha = max(alpha, fade);
    }
  }
  outColour = vec4(toScreen(colour), alpha);
}`;

export type MapUniforms = ReturnType<typeof createUniforms>;

/** The same objects are in all materials of the map, so a change shows everywhere. */
export function createUniforms(unitsPerUv: number) {
  return {
    uCamera: { value: new Vector3() },
    uSun: { value: new Vector3(0.45, 0.8, 0.35).normalize() },
    uSky: { value: SKY },
    uCentre: { value: new Vector3() },
    /** Metres. Zero is no limit. */
    uLimit: { value: 0 },
    uSeesBeyond: { value: 0 },
    uHaze: { value: 0.0006 },
    uCut: { value: 0 },
    /** How far everything is from the one who looks, in all directions. */
    uSight: { value: null as CubeTexture | null },
    uSightAt: { value: new Vector3() },
    uSightFar: { value: 1 },
    uSightSector: { value: new Vector3(0, -1, -2) },
    uWatch: { value: null as Texture | null },
    uWatchRows: { value: 1 },
    uWatchCount: { value: 0 },
    uWatchAt: {
      value: Array.from({ length: MAX_ENEMIES }, () => new Vector4()),
    },
    uWatchWay: {
      value: Array.from({ length: MAX_ENEMIES }, () => new Vector3()),
    },
    uWatchFar: { value: 1 },
    uLayers: { value: null as DataArrayTexture | null },
    uGround: { value: null as Texture | null },
    uUvScale: { value: 1 / unitsPerUv },
  };
}

/** The walls of the map are open on one side here and there, and would be holes from there. */
const sideOf = (name: string) => (name === "ground" ? FrontSide : DoubleSide);

type MaterialName = "ground" | "solid" | "cutout" | "glass";

const MATERIAL_OF: Record<PartKind | "ground", MaterialName> = {
  ground: "ground",
  solid: "solid",
  soft: "solid",
  cutout: "cutout",
  leaves: "cutout",
  glass: "glass",
};

function createMaterial(
  uniforms: MapUniforms,
  name: MaterialName,
  define?: string,
) {
  const isGlass = name === "glass";
  return new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      ...uniforms,
      ...(name === "ground" && { uUvScale: { value: 1 / 32_000 } }),
    },
    defines: {
      UP_DOWN_SLOPE: UP_DOWN_SLOPE.toFixed(4),
      MAX_WATCHING: MAX_ENEMIES,
      ...(define && { [define]: "" }),
    } as Record<string, string | number>,
    side: sideOf(name),
    transparent: isGlass,
    depthWrite: !isGlass,
  });
}

export function createMaterials(uniforms: MapUniforms) {
  const materials: Record<MaterialName, RawShaderMaterial> = {
    ground: createMaterial(uniforms, "ground", "GROUND"),
    solid: createMaterial(uniforms, "solid"),
    cutout: createMaterial(uniforms, "cutout", "CUTOUT"),
    glass: createMaterial(uniforms, "glass", "GLASS"),
  };
  function mark(name: "SIGHT" | "WATCHED", isOn: boolean) {
    for (const material of Object.values(materials)) {
      if (isOn === name in material.defines) continue;
      if (isOn) material.defines[name] = "";
      else delete material.defines[name];
      material.needsUpdate = true;
    }
  }
  return {
    ...materials,
    of: (kind: PartKind | "ground") => materials[MATERIAL_OF[kind]],
    /** Hides everything above a height. Null shows it all. */
    setCut(height: number | null) {
      uniforms.uCut.value = height ?? 0;
      for (const [name, material] of Object.entries(materials)) {
        const isCut = height !== null;
        if (isCut === "CUT" in material.defines) continue;
        if (isCut) material.defines.CUT = "";
        else delete material.defines.CUT;
        // The insides of walls show where they are cut.
        material.side = isCut ? DoubleSide : sideOf(name);
        material.needsUpdate = true;
      }
    },
    /** Marks what is seen from a place. */
    setSight: (isOn: boolean) => mark("SIGHT", isOn),
    /** Marks what the enemies see. */
    setWatched: (isOn: boolean) => mark("WATCHED", isOn),
    dispose() {
      for (const material of Object.values(materials)) material.dispose();
    },
  };
}

export type MapMaterials = ReturnType<typeof createMaterials>;
