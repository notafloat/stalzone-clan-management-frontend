import {
  Color,
  DoubleSide,
  FrontSide,
  GLSL3,
  RawShaderMaterial,
  Vector3,
  type CubeTexture,
  type DataArrayTexture,
  type Texture,
} from "three";
import type { PartKind } from "@/lib/map3d/manifest";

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
    bool isPlain = isFloor
      ? isSeen(vWorld + vec3(0.0, 0.25, 0.0))
      : dot(normal, fromEye) < 0.0 && isSeen(vWorld + normal * 0.2);
    bool isHeadOnly = isFloor && !isPlain && isSeen(vWorld + vec3(0.0, 1.6, 0.0));
    if (isPlain) colour = mix(colour, vec3(0.08, 0.8, 0.22), 0.42);
    else if (isHeadOnly) colour = mix(colour, vec3(1.0, 0.6, 0.02), 0.45);
    else colour *= 0.4;
  }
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
    defines: define ? { [define]: "" } : {},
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
    setSight(isOn: boolean) {
      for (const material of Object.values(materials)) {
        if (isOn === "SIGHT" in material.defines) continue;
        if (isOn) material.defines.SIGHT = "";
        else delete material.defines.SIGHT;
        material.needsUpdate = true;
      }
    },
    dispose() {
      for (const material of Object.values(materials)) material.dispose();
    },
  };
}

export type MapMaterials = ReturnType<typeof createMaterials>;
