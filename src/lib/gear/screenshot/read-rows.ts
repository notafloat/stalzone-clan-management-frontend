// Reads the rows of a container's card: the artefacts in it, and what they add up to.
import type { CatalogItem, DraftArtefact } from "../gear";
import {
  MAX_TOTAL,
  PROPERTIES,
  type PropertyId,
  type Totals,
} from "../properties";
import { foldText } from "@/lib/fold";
import { HUES } from "./lines";
import { matchReadings, vote, type Match, type Name } from "./match";
import { heightOf, median } from "./pixels";
import { CARD_PASSES, EXACT, withSuffix, type LineReader } from "./read-line";
import { readNumber } from "./read-number";
import type { TitleReading } from "./title";
import type { Row } from "./titles";

type Property = (typeof PROPERTIES)[number];

const PROPERTY_NAMES: Name<Property>[] = PROPERTIES.map((property) => ({
  key: foldText(property.label),
  value: property,
}));

export const matchArtefact = (
  readings: TitleReading[],
  artefacts: Name<CatalogItem>[],
) => matchReadings(readings, artefacts, { idOf: ({ id }) => id });

const matchProperty = (readings: TitleReading[]) =>
  matchReadings(readings, PROPERTY_NAMES, { idOf: ({ id }) => id });

/** "+15" can get lost but can't come from nothing, so readings without one have no say. */
export const voteLevel = (readings: TitleReading[]) =>
  vote(withSuffix(readings).map(({ level }) => level));

export function createRowReader(
  { readLine, readName }: LineReader,
  artefacts: Name<CatalogItem>[],
) {
  async function readArtefact(
    { left }: Row,
    first: TitleReading,
  ): Promise<DraftArtefact | null> {
    const readings = [first];
    let match: Match<CatalogItem, TitleReading> | null = null;
    for (const pass of CARD_PASSES.slice(1)) {
      readings.push(await readName([left], pass));
      match = matchArtefact(readings, artefacts).match;
      if (match && voteLevel(match.supporters).isSure) break;
    }
    if (!match) return null;
    return {
      itemId: match.value.id,
      name: match.value.name,
      level:
        withSuffix(match.supporters).length > 0
          ? voteLevel(match.supporters).value
          : 0,
      grade: HUES[left.hue - 1].grade,
    };
  }

  /** What is good for the player is green and the rest red, which also tells the sign of a value. */
  async function readTotal(
    row: Row,
    size: number,
    { id, better }: Property,
  ): Promise<[PropertyId, number] | null> {
    const { grade } = HUES[row.left.hue - 1];
    if (grade !== "green" && grade !== "red") return null;
    const isNegative = (grade === "green") === (better === "lower");
    const value = await readNumber(
      readLine,
      { line: row.right, size, isNegative },
      MAX_TOTAL,
    );
    return value ? [id, isNegative ? -value : value] : null;
  }

  return async function readRows(rows: Row[]) {
    const found: DraftArtefact[] = [];
    const totals: Totals = {};
    const size = median(rows.map(({ right }) => heightOf(right)));
    // The edge of the list can cut the first or last row, which is lower then.
    for (const row of rows.filter(
      ({ right }) => heightOf(right) >= 0.8 * size,
    )) {
      const first = await readName([row.left], CARD_PASSES[0]);
      const property = matchProperty([first]).closest;
      const artefact = matchArtefact([first], artefacts).closest;
      const isProperty =
        !first.hasSuffix &&
        (property?.distance ?? Infinity) < (artefact?.distance ?? Infinity);
      if (isProperty) {
        const match =
          property && property.distance <= EXACT
            ? property
            : matchProperty([
                first,
                await readName([row.left], CARD_PASSES[1]),
                await readName([row.left], CARD_PASSES[2]),
              ]).match;
        const total = match && (await readTotal(row, size, match.value));
        if (total) totals[total[0]] = total[1];
      } else if (first.hasSuffix || (artefact?.distance ?? Infinity) <= 2) {
        const read = await readArtefact(row, first);
        if (read) found.push(read);
      }
    }
    return { artefacts: found, totals };
  };
}
