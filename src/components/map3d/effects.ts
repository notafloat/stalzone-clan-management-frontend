import {
  Color,
  Group,
  Mesh,
  type Ray,
  Vector3,
  type Camera,
  type Material,
  type Scene,
  type WebGLRenderer,
} from "three";
import {
  effectOf,
  grenadeOf,
  isInstant,
  type EffectKind,
  type Throw,
} from "@/lib/map3d/field";
import type { GrenadesOf } from "@/lib/map3d/settings";
import {
  createBurst,
  createFlames,
  createPuffs,
  createStreaks,
  spread,
  type Part,
} from "./effect-parts";
import { FILLS, type Zone } from "./effect-pass";
import { createGrenade, flightPoint, spinGrenade } from "./grenades";

/** The floor there: this far above the point, or this far below. */
export type FloorUnder = (
  point: Vector3,
  above: number,
  below: number,
) => number | null;

const FADE_SECONDS = 1.5;

/** Bright drops that fly out of the middle. */
const drops = (colours: [string, string], speed: number) =>
  createStreaks({
    count: 26,
    size: [0.09, 0.16],
    colours,
    opacity: 1,
    life: 0.7,
    speed: { out: speed, up: speed * 0.8 },
    pull: 14,
  });

const puff = (colours: [string, string]) =>
  createPuffs(1.3, {
    count: 9,
    size: 1.3,
    opacity: 0.4,
    colours,
    grow: 0.25,
    rise: 0.5,
  });

type Look = {
  /** Fills the whole area, how fast it gets there and how dense it is. */
  fill: Zone["fill"];
  colour: string;
  strength: number;
  growth: number;
  /** Seconds, if it is gone before the grenade's time is over. */
  lasts?: number;
  /** Everything else, on the floor under these places. */
  parts: (onFloor: (places: Vector3[]) => Vector3[], radius: number) => Part[];
  /** Gone soon after it went off. */
  start: () => Part[];
};

/**
 * As the game looks since its patch of 3 June 2026, which gave allies and
 * enemies different pictures of the same grenade:
 * https://store.steampowered.com/news/app/1818450/view/708899744197378148
 */
function lookOf(kind: EffectKind, seenBy: GrenadesOf): Look {
  const isEnemy = seenBy === "enemies";
  switch (kind) {
    case "smoke":
      return {
        fill: FILLS.smoke,
        colour: "#979997",
        strength: 1,
        growth: 5,
        parts: () => [],
        start: () => [],
      };
    case "stink":
      return {
        fill: FILLS.haze,
        colour: isEnemy ? "#a3a417" : "#c9c8c1",
        strength: isEnemy ? 1 : 0.8,
        growth: 2.2,
        parts: () => [],
        start: () => [puff(isEnemy ? ["#b3b32c", "#83851a"] : PALE)],
      };
    case "napalm":
      return {
        fill: FILLS.edge,
        colour: isEnemy ? "#ff8b3a" : "#dcdcd8",
        // Allies see the fire, but hardly the edge.
        strength: isEnemy ? 0.9 : 0.07,
        growth: 7,
        parts: (onFloor, radius) => [
          createFlames(onFloor(spread(16, radius * 0.8, 11)), {
            size: 1.05,
            colours: isEnemy ? ["#ffe9b8", "#ff7a26"] : ["#ffffff", "#c4c6c4"],
            opacity: isEnemy ? 0.95 : 0.6,
          }),
          createStreaks({
            places: onFloor(spread(26, radius * 0.9, 21)),
            size: [0.05, 0.5],
            colours: isEnemy ? ["#ffd9a0", "#ff8a2a"] : ["#ffffff", "#c9cbc9"],
            opacity: isEnemy ? 0.95 : 0.6,
            life: 1.2,
            speed: { out: 1.3, up: 2.1 },
          }),
        ],
        start: () => [
          createBurst({ size: 1.1, life: 0.3, colours: WARM }),
          drops(["#fff2d8", "#ff9b45"], 5),
          puff(PALE),
        ],
      };
    case "heal":
      return {
        fill: FILLS.edge,
        colour: isEnemy ? "#d9dbd5" : "#3fe06c",
        strength: isEnemy ? 0.35 : 0.95,
        growth: 7,
        parts: (onFloor, radius) => [
          createStreaks({
            places: onFloor(spread(9, radius * 0.95, 31)),
            size: [0.035, 1.5],
            colours: isEnemy ? ["#ffffff", "#c9cbc9"] : ["#c8ffd8", "#3fe06c"],
            opacity: isEnemy ? 0.35 : 0.75,
            life: 1.6,
            speed: { out: 0, up: 0.9 },
          }),
        ],
        start: () => [
          createBurst({ size: 1, life: 0.28, colours: WARM }),
          drops(isEnemy ? ["#ffffff", "#c9cbc9"] : ["#d9ffe2", "#46e274"], 5),
          puff(isEnemy ? PALE : ["#5cf08a", "#1fae4b"]),
        ],
      };
    case "flash":
      return {
        fill: FILLS.none,
        colour: "#ffffff",
        strength: 0,
        growth: 9,
        lasts: 1.3,
        parts: () => [],
        start: () => [
          createBurst({ size: 3.1, life: 0.45, colours: ["#fff", "#e9f4ff"] }),
          drops(["#ffffff", "#dfefff"], 8),
          createPuffs(1.5, {
            count: 14,
            size: 1.5,
            opacity: 0.5,
            colours: ["#ffffff", "#c9ced2"],
            grow: 0.8,
            rise: 0.35,
          }),
        ],
      };
    case "blast":
      return {
        fill: FILLS.none,
        colour: "#ffffff",
        strength: 0,
        growth: 14,
        parts: () => [],
        start: () => [
          createBurst({ size: 2.9, life: 0.22, colours: ["#fff", "#ffc36b"] }),
          drops(["#ffe2ab", "#ff8b3a"], 12),
          drops(["#5b5347", "#2e2a24"], 9),
          createPuffs(2, {
            count: 22,
            size: 2.1,
            opacity: 0.6,
            colours: ["#8d8579", "#3b3833"],
            grow: 0.8,
            rise: 0.7,
          }),
        ],
      };
    // There is only a clip from the eyes of the one who is hit: bright dust and drops.
    case "thunder":
      return {
        fill: FILLS.none,
        colour: "#ffffff",
        strength: 0,
        growth: 9,
        parts: () => [],
        start: () => [
          createBurst({ size: 2.6, life: 0.4, colours: ["#fff", "#ffe98a"] }),
          drops(["#ffffff", "#ffe35a"], 9),
          createPuffs(2.6, {
            count: 26,
            size: 2,
            opacity: 0.55,
            colours: ["#f1ede4", "#a59f94"],
            grow: 0.7,
            rise: 0.3,
          }),
        ],
      };
  }
}

const PALE: [string, string] = ["#e4e4e0", "#a9aaa6"];
const WARM: [string, string] = ["#fffdf0", "#ffd9a0"];
/** A puff at the start is gone after this. */
const START_SECONDS = 1.2;

/** As it is on the screen: the shader doesn't convert colours. */
const screenColour = (colour: string) =>
  new Vector3(...new Color().setStyle(colour).convertLinearToSRGB().toArray());

type Burst = { look: Look; parts: Group; start: Group; zone: Zone };

type Active = {
  thrown: Throw;
  /** Seconds of the page's clock when it was thrown. */
  startedAt: number;
  grenade: Mesh;
  burst: Burst | null;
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
  /** For the pass that draws smoke and edges over the picture. */
  zones: Zone[] = [];
  private readonly active = new Map<string, Active>();
  private seenBy: GrenadesOf = "allies";
  /** For the flash on the screen of those who look from close by. */
  onBurst: (thrown: Throw) => void = () => {};

  /**
   * One of everything, never shown. As long as they exist the graphics card
   * keeps their programs; making them takes seconds, and would stop the picture
   * at every first throw.
   */
  private readonly samples = groupOf([
    createGrenade("smoke"),
    createFlames([new Vector3()], { size: 1, colours: PALE, opacity: 1 }),
    createBurst({ size: 1, life: 1, colours: PALE }),
    drops(PALE, 1),
    puff(PALE),
  ]);

  constructor(private readonly floorUnder: FloorUnder) {}

  /** Best before the first throw. */
  prepare(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
    return renderer.compileAsync(this.samples, camera, scene);
  }

  get isActive() {
    return this.active.size > 0;
  }

  add(thrown: Throw, now: number, age = 0) {
    if (this.active.has(thrown.id)) return;
    const grenade = createGrenade(thrown.kind);
    this.group.add(grenade);
    this.active.set(thrown.id, {
      thrown,
      startedAt: now - age,
      grenade,
      burst: null,
    });
  }

  /** Whether grenades look as those of allies or of enemies do. */
  showAs(seenBy: GrenadesOf) {
    if (this.seenBy === seenBy) return;
    this.seenBy = seenBy;
    for (const active of this.active.values()) this.clearBurst(active);
  }

  /** The game marks no edges and no time: on foot it is as there. */
  update(
    now: number,
    centre: Vector3,
    limit: number,
    hasMarks: boolean,
  ): EffectLabel[] {
    const labels: EffectLabel[] = [];
    this.zones = [];
    for (const [id, active] of this.active) {
      const { thrown, startedAt, grenade } = active;
      const { radius, seconds, label, colour } = grenadeOf(thrown.kind);
      const time = now - startedAt;
      const age = time - thrown.flight;
      if (age < 0) {
        flightPoint(thrown, time, grenade.position);
        spinGrenade(grenade, thrown, time);
        continue;
      }
      if (age > seconds) {
        this.remove(id);
        continue;
      }
      if (grenade.visible) {
        grenade.visible = false;
        // Those who come later haven't seen it.
        if (age < 0.3) this.onBurst(thrown);
      }
      const { look, parts, start, zone } = (active.burst ??=
        this.createBurst(thrown));
      const isInSight = zone.at.distanceTo(centre) - radius <= limit;
      const lasts = look.lasts ?? seconds;
      const fade = fadeAt(age, lasts, FADE_SECONDS);
      parts.visible = isInSight && age <= lasts;
      setTime(parts, age, fade);
      const startLasts = Math.max(START_SECONDS, look.lasts ?? 0);
      start.visible = isInSight && age <= startLasts;
      setTime(start, age, fadeAt(age, startLasts, startLasts * 0.7));
      zone.age = age;
      zone.radius = radius * (1 - Math.exp(-age * look.growth));
      if (!isInSight) continue;

      zone.strength = look.strength * fade;
      zone.mark = hasMarks ? screenColour(colour) : null;
      if (zone.fill !== FILLS.none || zone.mark) this.zones.push(zone);
      if (!hasMarks) continue;
      labels.push({
        id: `effect-${id}`,
        at: zone.at.clone().setY(zone.at.y + radius * 0.6 + 1),
        text: isInstant(thrown.kind)
          ? label
          : `${label} · ${Math.ceil(seconds - age)} с`,
        colour,
      });
    }
    return labels;
  }

  /** Whether there is smoke between two points. Its thin edge doesn't count. */
  isSmokeBetween(from: Vector3, to: Vector3) {
    const way = to.clone().sub(from);
    const length = way.length();
    way.normalize();
    return [...this.active.values()].some(({ burst }) => {
      if (burst?.zone.fill !== FILLS.smoke) return false;
      const { at, radius } = burst.zone;
      const middle = at.clone().sub(from);
      const along = Math.min(Math.max(middle.dot(way), 0), length);
      return middle.addScaledVector(way, -along).length() < radius * 0.85;
    });
  }

  /** What a look goes into, up to there. In the middle of several it is the one it goes through most. */
  find(ray: Ray, far: number): Throw | null {
    let found: { thrown: Throw; share: number } | null = null;
    for (const { thrown, burst } of this.active.values()) {
      if (!burst) continue;
      const { at } = burst.zone;
      const { radius } = grenadeOf(thrown.kind);
      const share = ray.distanceToPoint(at) / radius;
      const starts = at.distanceTo(ray.origin) - radius;
      if (share > 1 || starts > far) continue;
      if (!found || share < found.share) found = { thrown, share };
    }
    return found?.thrown ?? null;
  }

  private createBurst({ kind, to }: Throw): Burst {
    const { radius } = grenadeOf(kind);
    const look = lookOf(effectOf(kind), this.seenBy);
    const at = new Vector3(...to);
    // What touched a wall burns under it.
    const onFloor = (places: Vector3[]) =>
      places.flatMap((place) => {
        const point = place.clone().add(at);
        const floor = this.floorUnder(point, 1.2, 4);
        return floor === null ? [] : [place.setY(floor - at.y)];
      });
    const parts = groupOf(look.parts(onFloor, radius));
    const start = groupOf(look.start());
    for (const group of [parts, start]) {
      group.position.copy(at);
      this.group.add(group);
    }
    const zone: Zone = {
      at,
      radius: 0,
      fill: look.fill,
      colour: screenColour(look.colour),
      strength: 0,
      age: 0,
      mark: null,
    };
    return { look, parts, start, zone };
  }

  private clearBurst(active: Active) {
    if (!active.burst) return;
    this.discard(active.burst.parts);
    this.discard(active.burst.start);
    active.burst = null;
  }

  private discard(object: Group | Mesh) {
    this.group.remove(object);
    object.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      part.geometry.dispose();
      (part.material as Material).dispose();
    });
  }

  remove(id: string) {
    const active = this.active.get(id);
    if (!active) return;
    this.discard(active.grenade);
    this.clearBurst(active);
    this.active.delete(id);
  }

  clear() {
    for (const id of [...this.active.keys()]) this.remove(id);
    this.zones = [];
  }

  dispose() {
    this.clear();
    this.discard(this.samples);
  }
}

/** `add` complains when there is nothing to add. */
function groupOf(parts: Mesh[]) {
  const group = new Group();
  for (const part of parts) group.add(part);
  return group;
}

const fadeAt = (age: number, lasts: number, fading: number) =>
  Math.min(1, Math.max(0, (lasts - age) / Math.min(fading, lasts / 2 || 1)));

function setTime({ children }: Group, age: number, fade: number) {
  for (const { material } of children as Part[]) {
    material.uniforms.uTime.value = age;
    material.uniforms.uFade.value = fade;
  }
}
