import { createStoredList } from "@/lib/stored-list";
import { possibleBonuses } from "./artefact-bonuses";
import { MAX_PERCENT, MIN_PERCENT } from "./artefact-quality";
import { MAX_ARTEFACTS, MAX_GEAR_LEVEL } from "./gear";
import { isPropertyId, type PropertyId, type Totals } from "./properties";

/** Names are unique: saving under a known one replaces it. */
export type Saved<T> = { name: string; build: T };

export type ContainerBuild = {
  itemId: string;
  artefacts: {
    itemId: string;
    level: number;
    percent: number;
    /** All it can have, those it already has first. */
    bonuses: PropertyId[];
  }[];
  known: Totals | null;
};

/** The ids of what is taken before a fight, in the order of taking. */
export type SuppliesBuild = string[];

export const MAX_SAVED = 8;
export const MAX_NAME_LENGTH = 40;

type Loose = Record<string, unknown>;

const isLoose = (value: unknown): value is Loose =>
  typeof value === "object" && value !== null;

const clamp = (value: unknown, min: number, max: number) =>
  Math.min(max, Math.max(min, Number(value) || 0));

function parseArtefact(value: unknown): ContainerBuild["artefacts"] {
  if (!isLoose(value) || typeof value.itemId !== "string") return [];
  const { itemId, level, percent } = value;
  // What the game gives it may have changed since.
  const possible = possibleBonuses(itemId);
  const order: unknown[] = Array.isArray(value.bonuses) ? value.bonuses : [];
  const chosen = possible
    .filter((id) => order.includes(id))
    .sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return [
    {
      itemId,
      level: Math.round(clamp(level, 0, MAX_GEAR_LEVEL)),
      percent: clamp(percent, MIN_PERCENT, MAX_PERCENT),
      bonuses: [...chosen, ...possible.filter((id) => !chosen.includes(id))],
    },
  ];
}

function parseContainer(value: unknown): ContainerBuild | null {
  if (!isLoose(value) || typeof value.itemId !== "string") return null;
  return {
    itemId: value.itemId,
    artefacts: Array.isArray(value.artefacts)
      ? value.artefacts.flatMap(parseArtefact).slice(0, MAX_ARTEFACTS)
      : [],
    known: isLoose(value.known)
      ? Object.fromEntries(
          Object.entries(value.known).filter(
            ([id, total]) => isPropertyId(id) && typeof total === "number",
          ),
        )
      : null,
  };
}

const parseSupplies = (value: unknown): SuppliesBuild | null =>
  Array.isArray(value)
    ? value.filter((id): id is string => typeof id === "string")
    : null;

const createSaved = <T>(key: string, parse: (value: unknown) => T | null) =>
  createStoredList<Saved<T>>(key, (list) =>
    list
      .flatMap((one) => {
        if (!isLoose(one) || typeof one.name !== "string") return [];
        const build = parse(one.build);
        return build === null ? [] : [{ name: one.name, build }];
      })
      .slice(0, MAX_SAVED),
  );

export const savedContainers = createSaved("containers", parseContainer);
export const savedSupplies = createSaved("supplies", parseSupplies);

export const isSameBuild = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
