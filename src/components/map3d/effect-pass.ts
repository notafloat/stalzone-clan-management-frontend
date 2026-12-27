import {
  BufferGeometry,
  DepthTexture,
  Float32BufferAttribute,
  GLSL3,
  Matrix4,
  Mesh,
  NoBlending,
  OrthographicCamera,
  PerspectiveCamera,
  RawShaderMaterial,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";
import { noiseTexture } from "./effect-parts";

/** More of them at once are drawn only without their smoke and light. */
const MOST = 8;

/** What the area of a grenade is filled with, as in the shader below. */
export const FILLS = { none: 0, smoke: 1, haze: 2, edge: 3 } as const;

export type Zone = {
  at: Vector3;
  /** As far as it has grown by now. */
  radius: number;
  fill: (typeof FILLS)[keyof typeof FILLS];
  colour: Vector3;
  strength: number;
  /** Seconds since it went off. */
  age: number;
  /** A line in this colour around it, for those who don't stand on the map. */
  mark: Vector3 | null;
};

const VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
out vec2 vAt;
void main() {
  vAt = position.xy;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
uniform sampler2D uPicture;
uniform sampler2D uDepth;
uniform sampler2D uNoise;
uniform mat4 uBack;
uniform int uCount;
uniform vec4 uBalls[${MOST}];
uniform vec4 uFills[${MOST}];
uniform vec3 uColours[${MOST}];
uniform vec4 uMarks[${MOST}];
in vec2 vAt;
out vec4 outColour;

const int STEPS = 12;

vec3 placeAt(float depth) {
  vec4 place = uBack * vec4(vAt, depth * 2.0 - 1.0, 1.0);
  return place.xyz / place.w;
}

float cloud(vec3 point, float time) {
  float level = textureLod(uNoise, point.xz * 0.1 + vec2(point.y * 0.07, time * 0.012), 0.0).r;
  float side = textureLod(uNoise, point.xy * 0.13 + vec2(time * 0.01, point.z * 0.06), 0.0).r;
  float small = textureLod(uNoise, point.zy * 0.33 + vec2(point.x * 0.21, -time * 0.03), 0.0).r;
  return level * 0.4 + side * 0.4 + small * 0.2;
}

void main() {
  float depth = textureLod(uDepth, vAt * 0.5 + 0.5, 0.0).r;
  vec3 from = placeAt(0.0);
  vec3 point = placeAt(depth);
  float far = distance(from, point);
  vec3 look = (point - from) / max(far, 0.0001);
  bool isSky = depth >= 1.0;
  // How much of the map a pixel covers, for lines that stay visible from afar.
  float pixel = length(fwidth(point));
  // Hides that the way through the smoke is measured in a few steps only.
  float shift = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec4 sum = vec4(0.0);

  for (int i = 0; i < uCount; i++) {
    vec3 middle = uBalls[i].xyz;
    float radius = uBalls[i].w;
    float fill = uFills[i].x;
    float age = uFills[i].y;
    float strength = uFills[i].z;
    vec3 colour = uColours[i];
    float alpha = 0.0;

    if (fill > 0.5 && fill < 2.5) {
      // From where the look goes into the ball to where it comes out or ends.
      vec3 away = from - middle;
      float half1 = dot(away, look);
      float root = half1 * half1 - dot(away, away) + radius * radius;
      if (root > 0.0) {
        float start = max(-half1 - sqrt(root), 0.0);
        float end = min(-half1 + sqrt(root), far);
        float size = (end - start) / float(STEPS);
        float thick = 0.0;
        float light = 0.0;
        for (int s = 0; s < STEPS && size > 0.0 && thick < 7.0; s++) {
          vec3 here = from + look * (start + (float(s) + shift) * size);
          float share = distance(here, middle) / radius;
          float swirl = cloud(here, age);
          float dense = fill < 1.5
            ? smoothstep(1.0, 0.9, share + (0.5 - swirl) * 0.1) * (0.65 + 0.7 * swirl)
            : (1.9 * exp(-share * share * 7.0) + 0.5 * (1.0 - share))
              * smoothstep(0.22, 0.75, swirl);
          // What is in front counts more for how it looks.
          light += (swirl + (here.y - middle.y) / radius * 0.25) * dense * size * exp(-thick * 0.7);
          thick += dense * size;
        }
        float weight = (1.0 - exp(-thick * 0.7)) / 0.7;
        light = weight > 0.0001 ? light / weight : 0.5;
        alpha = 1.0 - exp(-thick * (fill < 1.5 ? 0.75 : 0.42) * strength);
        colour *= 0.8 + 0.4 * clamp(light, 0.0, 1.0);
      }
    } else if (fill > 2.5 && !isSky) {
      // Light on whatever there is at the edge: floors, walls, cars.
      vec3 away = point - middle;
      float inside = radius - length(away);
      float turn = atan(away.z, away.x) / 6.2831853;
      float wide = textureLod(uNoise, vec2(turn * 5.0, age * 0.05 + away.y * 0.03), 0.0).r;
      float thin = textureLod(uNoise, vec2(turn * 14.0, 0.4 - age * 0.09), 0.0).r;
      if (inside > 0.0) {
        float line = 1.0 - smoothstep(0.03, max(0.11, far * 0.004), inside);
        float reach = 0.35 + 1.7 * wide * wide;
        float beam = pow(max(1.0 - inside / reach, 0.0), 1.4)
          * smoothstep(0.38, 0.68, thin * 0.65 + wide * 0.45);
        float spots = smoothstep(0.55, 0.95, cloud(point * 2.0, age * 3.0));
        alpha = (line * (0.45 + 0.55 * thin) + beam + spots * 0.3) * strength;
        colour = mix(colour, vec3(1.0), beam * 0.25);
      }
      float burst = exp(-age * 5.0) * exp(-dot(away, away) * 0.45);
      alpha = min(alpha + burst * 0.8, 0.95);
    }

    if (uMarks[i].a > 0.0 && !isSky) {
      float off = abs(distance(point, middle) - uMarks[i].a);
      float line = 1.0 - smoothstep(0.05, max(0.12, min(pixel, 1.0) * 1.5), off);
      colour = mix(colour, uMarks[i].rgb, line);
      alpha = max(alpha, line * 0.9);
    }
    // Behind what has been drawn so far; the nearest come first.
    sum += vec4(colour * alpha, alpha) * (1.0 - sum.a);
    // Nobody sees what is behind thick smoke.
    if (sum.a > 0.985) break;
  }
  vec3 picture = texelFetch(uPicture, ivec2(gl_FragCoord.xy), 0).rgb;
  outColour = vec4(sum.rgb + picture * (1.0 - sum.a), 1.0);
}`;

const vectors = <T>(create: () => T) => Array.from({ length: MOST }, create);

/**
 * Smoke that has a depth, and light that lies on everything at the edge of an
 * area. Both need to know how far away things are, so while there is any, the
 * scene is first drawn into a picture that keeps its depth. Drawing it twice
 * would halve the frames.
 */
export class EffectPass {
  private readonly picture: WebGLRenderTarget;
  private readonly material: RawShaderMaterial;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera();
  private readonly geometry = new BufferGeometry();
  private readonly size = new Vector2();

  constructor(isSmooth: boolean) {
    this.picture = new WebGLRenderTarget(1, 1, {
      colorSpace: SRGBColorSpace,
      samples: isSmooth ? 4 : 0,
      depthTexture: new DepthTexture(1, 1),
    });
    // The same kind of picture as the smoothed one it is made of, or the
    // graphics card refuses to copy that one and all stays black.
    this.picture.texture.internalFormat = "RGBA8";
    // Without this the library's own materials would leave out the conversion
    // to the colours of a screen, and be compiled again for it.
    Object.assign(this.picture, { isXRRenderTarget: true });
    this.material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uPicture: { value: this.picture.texture },
        uDepth: { value: this.picture.depthTexture },
        uNoise: { value: noiseTexture() },
        uBack: { value: new Matrix4() },
        uCount: { value: 0 },
        uBalls: { value: vectors(() => new Vector4()) },
        uFills: { value: vectors(() => new Vector4()) },
        uColours: { value: vectors(() => new Vector3()) },
        uMarks: { value: vectors(() => new Vector4()) },
      },
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
    });
    // One triangle that is larger than the screen.
    const corners = [-1, -1, 0, 3, -1, 0, -1, 3, 0];
    this.geometry.setAttribute(
      "position",
      new Float32BufferAttribute(corners, 3),
    );
    const screen = new Mesh(this.geometry, this.material);
    screen.frustumCulled = false;
    this.scene.add(screen);
  }

  /** Best before there is any smoke: it takes the graphics card a while. */
  prepare(renderer: WebGLRenderer) {
    return renderer.compileAsync(this.scene, this.camera);
  }

  /** The scene, and over it what fills these zones. */
  render(
    renderer: WebGLRenderer,
    scene: Scene,
    camera: PerspectiveCamera | OrthographicCamera,
    zones: readonly Zone[],
  ) {
    if (zones.length === 0) {
      renderer.render(scene, camera);
      return;
    }
    const { uniforms } = this.material;
    const eye = camera.position;
    const shown = [...zones]
      .sort((a, b) => a.at.distanceTo(eye) - b.at.distanceTo(eye))
      .slice(0, MOST);
    shown.forEach((zone, i) => {
      const { at, radius, fill, age, strength, colour, mark } = zone;
      uniforms.uBalls.value[i].set(at.x, at.y, at.z, Math.max(radius, 0.01));
      uniforms.uFills.value[i].set(fill, age, strength, 0);
      uniforms.uColours.value[i].copy(colour);
      const edge = mark ? radius : 0;
      uniforms.uMarks.value[i].set(
        mark?.x ?? 0,
        mark?.y ?? 0,
        mark?.z ?? 0,
        edge,
      );
    });
    uniforms.uCount.value = shown.length;
    uniforms.uBack.value
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .invert();

    const { picture, size } = this;
    renderer.getDrawingBufferSize(size);
    if (picture.width !== size.x || picture.height !== size.y) {
      picture.setSize(size.x, size.y);
    }
    renderer.setRenderTarget(picture);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.picture.depthTexture?.dispose();
    this.picture.dispose();
    this.material.dispose();
    this.geometry.dispose();
  }
}
