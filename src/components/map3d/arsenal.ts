import type { PerspectiveCamera, WebGLRenderer } from "three";
import { MathUtils } from "three";
import {
  isRound,
  type Arms,
  type GrenadeKind,
  type Stance,
} from "@/lib/map3d/field";
import { GUN, scopeOf, type ScopeId } from "@/lib/map3d/weapons";
import { Gun, Hands, type Held } from "./hands";
import { HandsView } from "./hands-view";
import type { Grips } from "./parkour";

/** For the page: what is in the hands, and what the eye sees through. */
export type WeaponState = {
  held: Held;
  ammo: number;
  isLoading: boolean;
  scope: ScopeId;
  zoom: number;
  /** The eye is at the sights. */
  isAimed: boolean;
};

type Situation = {
  held: Held | null;
  /** The hands are needed for a rope, a ladder or an edge. */
  isBusy: boolean;
  stance: Stance;
  isMoving: boolean;
  isInAir: boolean;
};

const ROUND_KICK = { up: 2.2, seconds: 0.22 };

/** What the player on foot has in their hands: grenades, the launcher and the rifle. */
export class Arsenal {
  readonly hands = new Hands();
  scope: ScopeId = "scope-none";
  /** The right button is down. */
  isAiming = false;
  /** Degrees off the middle, and degrees that it kicks up and to a side. */
  onShot: (spread: number, up: number, side: number) => void = () => {};
  onRound: (kind: GrenadeKind, up: number) => void = () => {};
  onState: (state: WeaponState | null) => void = () => {};
  private readonly gun = new Gun();
  private readonly view = new HandsView();
  private aim = 0;
  private zoomStep = 0;
  private isTapped = false;
  private sinceRound = 10;
  private sent = "";

  constructor() {
    this.hands.onLoaded = () => {
      if (this.hands.held === "gun") this.gun.ammo = GUN.magazine;
    };
  }

  private get isGun() {
    return this.hands.held === "gun";
  }

  /** How many times larger everything is now. */
  get zoom() {
    if (!this.isGun) return 1;
    const { zooms } = scopeOf(this.scope);
    const most = zooms[this.zoomStep % zooms.length];
    return 1 + (most - 1) * MathUtils.smoothstep(this.aim, 0, 1);
  }

  get arms(): Arms | null {
    return this.aim > 0.5 ? "aim" : this.hands.arms;
  }

  /** Whoever shoots or aims doesn't run. */
  get isAlert() {
    const { held, isTrigger } = this.hands;
    const isArmed = held === "gun" || (held !== null && isRound(held));
    return isArmed && (this.isAiming || isTrigger);
  }

  tap() {
    this.isTapped = true;
    this.hands.tap();
  }

  /** The buttons aren't held any more, and nothing flies because of that. */
  letGo() {
    this.isAiming = false;
    this.hands.stop();
  }

  reload() {
    const { gun, hands } = this;
    if (!this.isGun || gun.ammo >= GUN.magazine) return;
    hands.load(gun.reloadSeconds);
  }

  /** False if this sight has only one. */
  changeZoom(step: number) {
    const { length } = scopeOf(this.scope).zooms;
    if (length < 2 || !this.isAiming || !this.isGun) return false;
    this.zoomStep = MathUtils.clamp(this.zoomStep + step, 0, length - 1);
    return true;
  }

  setScope(scope: ScopeId) {
    if (scope === this.scope) return;
    this.scope = scope;
    this.zoomStep = 0;
  }

  update(seconds: number, situation: Situation) {
    const { hands, gun } = this;
    hands.wanted = situation.isBusy ? null : situation.held;
    hands.update(seconds);
    this.sinceRound += seconds;
    const { held } = hands;
    const isArmed = held === "gun" || (held !== null && isRound(held));
    const canShoot = isArmed && hands.isReady;
    const change = seconds / GUN.aim;
    const isGoingUp = this.isAiming && canShoot;
    this.aim = MathUtils.clamp(this.aim + (isGoingUp ? change : -change), 0, 1);

    const isFiring = canShoot && (hands.isTrigger || this.isTapped);
    this.isTapped = false;
    const shots = gun.update(seconds, isFiring && held === "gun");
    for (let i = 0; i < shots; i++) {
      const { up, side } = gun.kick(situation.stance);
      this.onShot(this.spread(situation), up, side);
    }
    if (canShoot && held === "gun" && gun.ammo === 0) this.reload();
    if (isFiring && held !== "gun") {
      this.onRound(held, ROUND_KICK.up);
      this.sinceRound = 0;
      // One round, one press.
      hands.isTrigger = false;
      hands.load();
    }
    this.report();
  }

  private spread({ stance, isMoving, isInAir }: Situation) {
    const { spread, hipSpread, spreadOf } = GUN;
    let degrees = MathUtils.lerp(hipSpread, spread, this.aim);
    if (isInAir) degrees *= spreadOf.jumping;
    else if (isMoving) degrees *= spreadOf.moving;
    if (stance === "prone") degrees *= spreadOf.prone;
    return degrees;
  }

  private report() {
    const { held, phase } = this.hands;
    const isArmed = held === "gun" || (held !== null && isRound(held));
    const state: WeaponState | null = isArmed
      ? {
          held,
          ammo: held === "gun" ? this.gun.ammo : Number(phase !== "load"),
          isLoading: phase === "load",
          scope: this.scope,
          zoom: this.zoomNow,
          isAimed: this.aim > 0.85,
        }
      : null;
    const text = JSON.stringify(state);
    if (text === this.sent) return;
    this.sent = text;
    this.onState(state);
  }

  private get zoomNow() {
    const { zooms } = scopeOf(this.scope);
    return zooms[this.zoomStep % zooms.length];
  }

  draw(
    renderer: WebGLRenderer,
    camera: PerspectiveCamera,
    seconds: number,
    body: {
      speed: number;
      isRunning: boolean;
      isInAir: boolean;
      grips: Grips | null;
    },
  ) {
    const kicked = Math.max(0, 1 - this.sinceRound / ROUND_KICK.seconds) * 2.2;
    const { hands, scope, aim, gun } = this;
    const recoil = Math.max(gun.recoil, kicked);
    this.view.render(
      renderer,
      { hands, scope, aim, recoil, camera, ...body },
      seconds,
    );
  }

  dispose() {
    this.view.dispose();
  }
}
