import { MathUtils, Vector3 } from "three";
import type { Move, Stance } from "@/lib/map3d/field";
import { LADDERS } from "@/lib/map3d/ladders";
import { findSpot, type IsClear } from "./ropes";
import type { Walker } from "./walker";

// How the game's own movement works is in its article, the times and distances
// are measured frame by frame on the clips there. The game gives no numbers.
// https://vk.ru/@stalcraft_official-sistema-peredvizheniya

const UP = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);

/** Over the feet. What is lower is walked up, what is higher is out of reach. */
const LOW = 0.62;
/** Up to here a jump goes right on top, without hanging. */
const VAULT = 1.5;
const REACH = 1.95;
/** From the edge down to the feet of somebody who hangs on it. */
const HANG = 1.85;
/** From the middle of the body to the wall. */
const OFF_WALL = 0.36;
const VAULT_AHEAD = 0.95;
const GRAB_AHEAD = 0.75;
const ALONG_SPEED = 0.9;
const LEAP = { away: 5.5, up: 6.5 };
const CATCH_UP = 13;
/** How far apart the looks for an edge are, and how deep it must be for the hands. */
const STEP = 0.12;
const DEPTH = 0.15;
/** Seconds on the way up: at least, and more for each metre. */
const CLIMB = { least: 0.35, perMetre: 0.24 };

const LADDER_SPEED = 1.2;
const LADDER_REACH = 1.1;
/** From the rungs to the middle of the body. */
const OFF_LADDER = 0.42;
const RUNG = 0.33;

export type HoldInput = {
  right: number;
  ahead: number;
  /** Space went down just now. */
  isPressed: boolean;
  look: Vector3;
};

/** Where the hands are, for those who see them from their own eyes. */
export type Grips = { left: Vector3; right: Vector3 };

/** Something the player holds on to instead of walking. */
export interface Hold {
  readonly move: Move;
  readonly grips: Grips | null;
  /** Null once they are off it. */
  update(seconds: number, input: HoldInput): Hold | null;
}

type Ledge = {
  /** On its front side, as high as its top. */
  edge: Vector3;
  /** From the wall to the player, level. */
  out: Vector3;
};

/** The highest edge before the player between two heights. */
function findLedge(
  walker: Walker,
  { x, z }: Vector3,
  ahead: Vector3,
  low: number,
  high: number,
  reach: number,
): Ledge | null {
  const from = new Vector3(x, high + STEP, z);
  const metresAt = () => walker.cast(from, ahead, reach + DEPTH);
  let above = metresAt()?.distance ?? Infinity;
  for (let y = high; y > low - STEP; y -= STEP) {
    from.y = y;
    const wall = metresAt();
    const metres = wall?.distance ?? Infinity;
    const isEdge = metres <= reach && above > metres + DEPTH;
    above = metres;
    if (!wall || !isEdge || wall.normal.y > 0.6) continue;
    const over = from.clone().addScaledVector(ahead, metres + 0.08);
    over.y = y + STEP + 0.03;
    const top = walker.cast(over, DOWN, STEP * 2 + 0.1);
    if (!top || top.normal.y < 0.7) continue;
    if (top.point.y < low || top.point.y > high) continue;
    const edge = wall.point.clone().setY(top.point.y);
    // Under an overhang the look may meet its lower side, which has no front.
    const isFront = wall.normal.y > -0.6;
    const out = isFront ? wall.normal.clone() : ahead.clone().negate();
    return { edge, out: out.setY(0).normalize() };
  }
  return null;
}

type Spot = { at: Vector3; stance: Stance };

/** Where to stand on top of it. Crouched, if there is no more room. */
function spotOn(walker: Walker, { edge, out }: Ledge): Spot | null {
  for (const stance of ["stand", "crouch"] as const) {
    for (const metres of [0.35, 0.2, 0.5, 0.7]) {
      const at = edge.clone().addScaledVector(out, -metres);
      const floor = walker.floorUnder(at, 0.25, 0.25);
      if (floor === null) continue;
      at.y = floor;
      const spot = walker.besideWalls(at, stance);
      if (spot) return { at: spot, stance };
    }
  }
  return null;
}

const gripsOn = ({ edge, out }: Ledge, apart = 0.2): Grips => {
  const right = new Vector3().crossVectors(UP, out);
  return {
    left: edge.clone().addScaledVector(right, -apart),
    right: edge.clone().addScaledVector(right, apart),
  };
};

/** On the way up over an edge, or from a ladder onto the floor next to it. */
class Climb implements Hold {
  readonly move = "climb";
  readonly grips: Grips | null;
  private readonly from: Vector3;
  private readonly seconds: number;
  private time = 0;

  constructor(
    private readonly walker: Walker,
    private readonly spot: Spot,
    ledge: Ledge | null,
  ) {
    this.from = walker.position.clone();
    const rise = Math.max(0, spot.at.y - this.from.y);
    this.seconds = CLIMB.least + CLIMB.perMetre * rise;
    this.grips = ledge && gripsOn(ledge, 0.24);
  }

  update(seconds: number) {
    const { walker, from, spot } = this;
    this.time = Math.min(1, this.time + seconds / this.seconds);
    // The hands pull the body up first, and then it goes over the edge.
    const up = MathUtils.smoothstep(this.time, 0, 0.72);
    const over = MathUtils.smoothstep(this.time, 0.42, 1);
    const at = from.clone().lerp(spot.at, over);
    at.y = MathUtils.lerp(from.y, spot.at.y, up);
    walker.carry(at, new Vector3());
    if (this.time < 1) return this;
    walker.setStance(spot.stance);
    return null;
  }
}

class Hang implements Hold {
  readonly move = "hang";

  constructor(
    private readonly walker: Walker,
    private ledge: Ledge,
  ) {}

  get grips() {
    return gripsOn(this.ledge);
  }

  update(seconds: number, input: HoldInput): Hold | null {
    const { walker, ledge } = this;
    if (input.ahead < 0) {
      walker.carry(walker.position.clone(), new Vector3());
      return null;
    }
    if (input.isPressed) {
      const flat = input.look.clone().setY(0).normalize();
      if (flat.dot(ledge.out) > 0.35) {
        const away = flat.multiplyScalar(LEAP.away).setY(LEAP.up);
        walker.carry(walker.position.clone(), away);
        return null;
      }
      const spot = spotOn(walker, ledge);
      if (spot) return new Climb(walker, spot, ledge);
    }
    if (input.right) this.goAlong(Math.sign(input.right), seconds);
    const share = 1 - Math.exp(-CATCH_UP * seconds);
    const at = walker.position.clone().lerp(bodyAt(this.ledge), share);
    walker.carry(at, new Vector3());
    return this;
  }

  /** To the side, and round a corner both ways. */
  private goAlong(side: number, seconds: number) {
    const { walker, ledge } = this;
    const { edge, out } = ledge;
    const along = new Vector3().crossVectors(UP, out).multiplyScalar(side);
    const into = out.clone().negate();
    const body = bodyAt(ledge);
    const nearEdge = (centre: Vector3, ahead: Vector3, reach: number) => {
      const { y } = edge;
      const found = findLedge(walker, centre, ahead, y - 0.3, y + 0.3, reach);
      return found && isRoomAt(walker, found) ? found : null;
    };
    const chest = body.clone().setY(edge.y - 0.4);
    const wall = walker.cast(chest, along, OFF_WALL + 0.12);
    if (wall) {
      const corner = nearEdge(body, along, OFF_WALL + 0.25);
      if (corner) this.ledge = corner;
      return;
    }
    const step = body
      .clone()
      .addScaledVector(along, ALONG_SPEED * seconds + 0.02);
    const next = nearEdge(step, into, OFF_WALL + 0.25);
    if (next) {
      // A little of what was looked ahead isn't gone yet.
      next.edge.addScaledVector(along, -0.02);
      this.ledge = next;
      return;
    }
    const round = edge
      .clone()
      .addScaledVector(along, OFF_WALL + 0.12)
      .addScaledVector(into, 0.3);
    const corner = nearEdge(round, along.clone().negate(), OFF_WALL + 0.5);
    if (corner) this.ledge = corner;
  }
}

const bodyAt = ({ edge, out }: Ledge) =>
  edge
    .clone()
    .addScaledVector(out, OFF_WALL)
    .setY(edge.y - HANG);

const isRoomAt = (walker: Walker, ledge: Ledge) =>
  walker.fits(bodyAt(ledge), "stand");

type Ladder = { foot: Vector3; top: number; out: Vector3 };
const ladders: Ladder[] = LADDERS.map(({ foot, top, out: [x, z] }) => ({
  foot: new Vector3(...foot),
  top,
  out: new Vector3(x, 0, z),
}));

class LadderRide implements Hold {
  readonly move = "ladder";

  constructor(
    private readonly walker: Walker,
    private readonly ladder: Ladder,
    private readonly isClear: IsClear,
  ) {}

  /** One hand on every second rung, the other on those between. */
  get grips(): Grips {
    const { foot, out } = this.ladder;
    const right = new Vector3().crossVectors(UP, out);
    const eyes = this.walker.position.y + this.walker.eyeHeight;
    const handAt = (side: number, shift: number) => {
      const rung = Math.round((eyes + 0.12 - shift) / (RUNG * 2)) * RUNG * 2;
      const hand = foot.clone().addScaledVector(right, side * 0.17);
      return hand.addScaledVector(out, 0.03).setY(rung + shift);
    };
    return { left: handAt(-1, 0), right: handAt(1, RUNG) };
  }

  update(seconds: number, input: HoldInput): Hold | null {
    const { walker, ladder, isClear } = this;
    const { foot, top, out } = ladder;
    const at = walker.position.clone();
    if (input.isPressed) {
      const away = out.clone().multiplyScalar(2).setY(2);
      walker.carry(at, away);
      return null;
    }
    const place = foot.clone().addScaledVector(out, OFF_LADDER);
    place.y = at.y + input.ahead * LADDER_SPEED * seconds;
    const floor = walker.floorUnder(place, 0.4, 0.05);
    if (input.ahead < 0 && (floor !== null || place.y < foot.y - 0.5)) {
      place.y = Math.max(place.y, floor ?? place.y);
      walker.carry(place, new Vector3());
      return null;
    }
    // Where the hands would be over its end there is a floor to step onto.
    if (input.ahead > 0 && place.y > top - 1.4) {
      const above = place.clone().setY(top);
      const spot = findSpot(walker, isClear, above, 0.9, true);
      if (spot && spot.y > top - 1.4 && spot.y > place.y - 0.3) {
        return new Climb(walker, { at: spot, stance: "stand" }, null);
      }
      place.y = Math.min(place.y, top - 0.6);
    }
    const share = 1 - Math.exp(-CATCH_UP * seconds);
    at.x += (place.x - at.x) * share;
    at.z += (place.z - at.z) * share;
    at.y = place.y;
    walker.carry(at, new Vector3());
    return this;
  }
}

/** Takes hold of edges and ladders with Space, as in the game. */
export class Parkour {
  constructor(
    private readonly walker: Walker,
    private readonly isClear: IsClear,
  ) {}

  /** The player has pressed Space on the ground. Null if it is a jump. */
  start(look: Vector3, isGoingAhead: boolean): Hold | null {
    const ladder = this.ladder(look);
    if (ladder) return ladder;
    const { walker } = this;
    if (!isGoingAhead || walker.stance !== "stand") return null;
    const { y } = walker.position;
    const ledge = this.ledge(look, y + LOW, y + VAULT, VAULT_AHEAD);
    const spot = ledge && spotOn(walker, ledge);
    return spot ? new Climb(walker, spot, ledge) : null;
  }

  /** In the air, with Space held or pressed again. */
  grab(look: Vector3, isPressed: boolean): Hold | null {
    const { walker } = this;
    if (walker.stance !== "stand") return null;
    if (isPressed) {
      const ladder = this.ladder(look);
      if (ladder) return ladder;
    }
    const { y } = walker.position;
    const ledge = this.ledge(look, y + 0.35, y + REACH, GRAB_AHEAD);
    if (!ledge) return null;
    // Close to the ground, or an edge at the chest: right on top.
    const body = bodyAt(ledge);
    const isLow =
      ledge.edge.y < y + 1.1 || walker.floorUnder(body, HANG, 0.1) !== null;
    if (isLow || !isRoomAt(walker, ledge)) {
      const spot = spotOn(walker, ledge);
      return spot ? new Climb(walker, spot, ledge) : null;
    }
    return new Hang(walker, ledge);
  }

  private ledge(look: Vector3, low: number, high: number, reach: number) {
    const { walker } = this;
    const ahead = look.clone().setY(0).normalize();
    const ledge = findLedge(walker, walker.position, ahead, low, high, reach);
    // Not one that is passed by.
    return ledge && ledge.out.dot(ahead) < -0.35 ? ledge : null;
  }

  private ladder(look: Vector3) {
    const { x, y, z } = this.walker.position;
    const flat = look.clone().setY(0).normalize();
    const near = ladders.find(({ foot, top, out }) => {
      const isBefore = (x - foot.x) * out.x + (z - foot.z) * out.z > -0.1;
      const isFacing = flat.dot(out) < 0.2;
      return (
        Math.hypot(x - foot.x, z - foot.z) < LADDER_REACH &&
        y > foot.y - 1.6 &&
        y < top - 0.4 &&
        isBefore &&
        isFacing
      );
    });
    if (!near) return null;
    return new LadderRide(this.walker, near, this.isClear);
  }
}
