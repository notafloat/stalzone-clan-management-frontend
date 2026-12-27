import {
  grenadeOf,
  STANCES,
  stanceOfEnemy,
  STRUCTURES,
  structureOf,
  type Placed,
  type Stance,
  type StructureKind,
  type Throw,
} from "@/lib/map3d/field";
import type { Mode } from "@/lib/map3d/settings";

// What can be done with something on the map. Without three.js, like the tools.

export type Action =
  | "act-move"
  | "act-left"
  | "act-right"
  /** An enemy turns to the player. */
  | "act-face"
  | "act-stand"
  | "act-crouch"
  | "act-prone"
  | "act-see"
  /** One more of the same. */
  | "act-copy"
  | "act-remove"
  | "act-again"
  /** To where a grenade was thrown from. */
  | "act-origin";

/** Something that was put up, or a grenade while it lasts. */
export type Thing = { placed: Placed } | { thrown: Throw };

const STANCE_ACTIONS: Record<Stance, Action> = {
  stand: "act-stand",
  crouch: "act-crouch",
  prone: "act-prone",
};

/** The first one is at the top of the wheel, the others follow clockwise. */
export function actionsFor(
  thing: Thing,
  mode: Mode,
): { title: string; choices: Action[] } {
  if ("thrown" in thing) {
    const { kind, flight } = thing.thrown;
    return {
      title: grenadeOf(kind).label,
      // From above it is put down and not thrown.
      choices:
        flight > 0
          ? ["act-again", "act-origin", "act-remove", "act-copy"]
          : ["act-again", "act-remove", "act-copy"],
    };
  }
  const { kind } = thing.placed;
  const stance = stanceOfEnemy(kind);
  if (!stance) {
    return {
      title: structureOf(kind).short,
      choices: ["act-move", "act-right", "act-copy", "act-remove", "act-left"],
    };
  }
  const [first, second] = STANCES.filter((other) => other !== stance);
  return {
    title: "Враг",
    choices: [
      "act-move",
      // From above nobody is there to turn to.
      mode === "top" ? "act-right" : "act-face",
      STANCE_ACTIONS[first],
      STANCE_ACTIONS[second],
      "act-remove",
      "act-copy",
      "act-see",
    ],
  };
}

/** Which enemy it becomes, or null if that isn't what the action does. */
export const enemyAfter = (action: Action): StructureKind | null =>
  STRUCTURES.find(({ id }) => {
    const stance = stanceOfEnemy(id);
    return stance !== null && STANCE_ACTIONS[stance] === action;
  })?.id ?? null;
