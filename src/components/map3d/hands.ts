import { isRound, type Arms, type GrenadeKind } from "@/lib/map3d/field";
import { GUN } from "@/lib/map3d/weapons";

/** What the player can have in their hands. */
export type Held = "gun" | GrenadeKind;

/**
 * The order and the times of a throw, measured frame by frame on the clips of the
 * game's guide to grenades: the left hand pulls the pin, the right one goes back and
 * over the head, and waits there as long as the button is held.
 * https://vk.ru/@stalcraft_official-rukovodstvo-po-granatam-fgfk39
 */
export const THROW = {
  draw: 0.35,
  cock: 0.92,
  /** After the swing begins. */
  release: 0.1,
  /** Then the next one is taken out. */
  over: 0.5,
};
const LOWER_SECONDS = 0.2;
/** The database doesn't say how long a launcher takes, so this is a guess. */
const LOAD_SECONDS = 1.6;

export type HandsPhase =
  | "empty"
  | "raise"
  | "ready"
  | "lower"
  /** The gun or the launcher gets rounds. */
  | "load"
  | "cock"
  | "cocked"
  | "swing";

export const isThrown = (held: Held | null): held is GrenadeKind =>
  held !== null && held !== "gun" && !isRound(held);

/** What the hands do, one thing after another. How it looks is in `hands-view`. */
export class Hands {
  held: Held | null = null;
  phase: HandsPhase = "empty";
  /** Seconds since this phase began. */
  time = 0;
  /** How long it takes in all, if that isn't always the same. */
  lasts = 0;
  /** What the player wants to have in them. */
  wanted: Held | null = null;
  isTrigger = false;
  onThrow: (kind: GrenadeKind) => void = () => {};
  onLoaded: () => void = () => {};
  private isTapped = false;
  /** One throw, and then back to what was in the hands. It can't be stopped. */
  private quick: GrenadeKind | null = null;
  private isReleased = false;

  get isReady() {
    return this.phase === "ready" && this.held === this.wanted;
  }

  get isThrowing() {
    return ["cock", "cocked", "swing"].includes(this.phase);
  }

  get arms(): Arms | null {
    if (this.phase === "cock" || this.phase === "cocked") return "cocked";
    if (this.phase === "swing") return null;
    return isThrown(this.held) ? "grenade" : this.held && "gun";
  }

  /** Press and let go at once. */
  tap() {
    this.isTapped = true;
  }

  /** The key for a grenade pressed for a moment. */
  throwAtOnce(kind: GrenadeKind) {
    if (this.isThrowing) return;
    this.quick = kind;
  }

  load(seconds = LOAD_SECONDS) {
    if (this.phase === "ready") this.go("load", seconds);
  }

  update(seconds: number) {
    this.time += seconds;
    const { held, quick, time } = this;
    const wanted = quick ?? this.wanted;
    const isChange = held !== wanted;
    switch (this.phase) {
      case "empty":
        if (wanted) this.takeOut(wanted);
        break;
      case "raise":
        if (isChange) this.go("lower");
        else if (time >= this.lasts) this.go("ready");
        break;
      case "ready":
        if (isChange) this.go("lower");
        else if (isThrown(held) && (quick || this.isTrigger || this.isTapped)) {
          this.isTapped = false;
          this.go("cock", THROW.cock);
        }
        break;
      case "load":
        if (isChange) this.go("lower");
        else if (time >= this.lasts) {
          this.go("ready");
          this.onLoaded();
        }
        break;
      case "lower":
        if (time < LOWER_SECONDS) break;
        this.held = null;
        if (wanted) this.takeOut(wanted);
        else this.go("empty");
        break;
      case "cock":
        if (isChange) this.go("lower");
        else if (time >= THROW.cock) this.go("cocked");
        break;
      case "cocked":
        if (isChange) this.go("lower");
        else if (quick || !this.isTrigger) {
          this.isReleased = false;
          this.go("swing", THROW.over);
        }
        break;
      case "swing":
        if (!this.isReleased && time >= THROW.release) {
          this.isReleased = true;
          this.onThrow(held as GrenadeKind);
        }
        if (time < THROW.over) break;
        this.quick = null;
        this.held = null;
        if (this.wanted) this.takeOut(this.wanted);
        else this.go("empty");
        break;
    }
    if (this.phase !== "raise") this.isTapped = false;
  }

  /** The button isn't held any more, but not to throw: the pin goes back in. */
  stop() {
    this.isTrigger = false;
    const isWaiting = this.phase === "cock" || this.phase === "cocked";
    if (isWaiting && !this.quick) this.go("lower");
  }

  private takeOut(held: Held) {
    this.held = held;
    const isWeapon = held === "gun" || isRound(held);
    this.go("raise", isWeapon ? GUN.draw - LOWER_SECONDS : THROW.draw);
  }

  private go(phase: HandsPhase, lasts = 0) {
    this.phase = phase;
    this.lasts = lasts;
    this.time = 0;
  }
}

/** The rifle: when it shoots, where to, and how it kicks. */
export class Gun {
  ammo: number = GUN.magazine;
  private nextIn = 0;
  /** Shots one after another without letting go. */
  private burst = 0;
  private sinceShot = 10;

  /** From 0 to 1 right after a shot, for the picture of it. */
  get recoil() {
    return Math.max(0, 1 - this.sinceShot / 0.12);
  }

  /** How many shots leave it now: more than one if a frame took long. */
  update(seconds: number, isFiring: boolean) {
    this.sinceShot += seconds;
    this.nextIn = Math.max(this.nextIn - seconds, isFiring ? -seconds : 0);
    if (!isFiring) {
      this.burst = 0;
      return 0;
    }
    let shots = 0;
    while (this.nextIn <= 0 && this.ammo > 0) {
      this.nextIn += GUN.shotEvery;
      this.ammo--;
      this.burst++;
      shots++;
    }
    if (shots > 0) this.sinceShot = 0;
    return shots;
  }

  get reloadSeconds() {
    return this.ammo > 0 ? GUN.reloadLoaded : GUN.reload;
  }

  /** Degrees up, and to a side. */
  kick(stance: keyof typeof GUN.kickOf) {
    const { kick, firstKick, kickGrowth, growsAfter, kickOf } = GUN;
    const grown = 1 + Math.max(0, this.burst - growsAfter) * kickGrowth;
    const times = (this.burst <= 1 ? firstKick : grown) * kickOf[stance];
    const side = Math.random() < 0.5 ? -1 : 1;
    return { up: kick.up * times, side: kick.side * times * side };
  }
}
