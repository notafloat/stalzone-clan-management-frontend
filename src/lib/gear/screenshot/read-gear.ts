// Reads the titles of items, the artefacts in them and the owner's nickname. Every text is
// read in several ways, and at least two readings must agree.
import { foldText } from "@/lib/fold";
import {
  canUpgrade,
  holdsArtefacts,
  type CatalogItem,
  type DraftArtefact,
} from "../gear";
import type { Totals } from "../properties";
import { findWhiteTitles, listWidth, WHITE } from "./inspection";
import { findDivider } from "./layout";
import { findLines, HUES, type Line } from "./lines";
import { distance, matchReadings, type Match, type Name } from "./match";
import { readOwner, type Owner } from "./owner";
import { heightOf, median, widthOf, type Pixels } from "./pixels";
import {
  CARD_PASSES,
  createLineReader,
  EXACT,
  SLOT_PASSES,
  withSuffix,
} from "./read-line";
import { createRowReader, matchArtefact, voteLevel } from "./read-rows";
import type { Languages, Recognise } from "./recognise";
import type { TitleReading } from "./title";
import {
  findRows,
  findShortValue,
  findTitles,
  titleAbove,
  type Title,
} from "./titles";

/** One item title on a screenshot. */
export type ReadTitle = {
  text: string;
  /** Null if no item fits well enough. */
  item: CatalogItem | null;
  /** The skin that the title is the name of. */
  skin: string | null;
  /** Null if the number couldn't be read. */
  level: number | null;
  /** What a container's card lists, as far as it could be seen. */
  artefacts: DraftArtefact[];
  totals: Totals;
  /** False if a person should compare it with the screenshot. */
  isSure: boolean;
};

export type ReadScreenshot = { titles: ReadTitle[]; owner: Owner | null };

type NamedItem = { item: CatalogItem; skin: string | null };

/** Every name that can be on a screenshot. */
export type Vocabulary = {
  items: Name<NamedItem>[];
  artefacts: Name<CatalogItem>[];
  players: Name<string>[];
};

/** Slots shorten "Бронескелет «Альбатрос-Штурмовик»" to the part in quotes. */
const printedNames = (name: string) => [
  foldText(name),
  ...[...name.matchAll(/«([^»]+)»/g)].map(([, quoted]) => foldText(quoted)),
];

export function createVocabulary(
  catalog: CatalogItem[],
  players: string[],
): Vocabulary {
  const gear = catalog.filter(({ kind }) => kind !== "artefact");
  const artefacts = catalog.filter(({ kind }) => kind === "artefact");
  return {
    items: gear.flatMap((item) =>
      [null, ...item.aliases].flatMap((skin) =>
        printedNames(skin ?? item.name).map((key) => ({
          key,
          value: { item, skin },
        })),
      ),
    ),
    artefacts: artefacts.map((item) => ({
      key: foldText(item.name),
      value: item,
    })),
    players: players.map((name) => ({ key: foldText(name), value: name })),
  };
}

/** The shortest titles that aren't just patches of a picture, in letter heights. */
const MIN_UNKNOWN_WIDTH = 3.5;

/** The title's colour is the item's rank, and only armour and weapons have a "+N". */
const matchItem = (
  readings: TitleReading[],
  { hue }: Title,
  { items }: Vocabulary,
) =>
  matchReadings(readings, items, {
    idOf: ({ item }) => item.id,
    accepts: ({ item }, { hasSuffix }) =>
      (hue === WHITE || item.rank === HUES[hue - 1].rank) &&
      (!hasSuffix || canUpgrade(item.kind)),
  });

/** A title after it was read in a few ways. */
type TitleResult = {
  title: Title;
  readings: TitleReading[];
  match: Match<NamedItem, TitleReading> | null;
};

type Found = ReadTitle & { x: number; y: number };

const placeOf = ({ lines: [first] }: Title) => ({ x: first.x0, y: first.y0 });

function describeItem(
  title: Title,
  readings: TitleReading[],
  {
    value: { item, skin },
    distance,
    supporters,
  }: Match<NamedItem, TitleReading>,
): Found {
  let level = voteLevel(supporters);
  if (withSuffix(supporters).length === 0) {
    // Right for a container. For a weapon a person should confirm that there is no "+N".
    const isHidden =
      title.lines.some(findDivider) || readings.some(({ isCut }) => isCut);
    const canHaveOne = canUpgrade(item.kind);
    level = { value: canHaveOne && isHidden ? null : 0, isSure: !canHaveOne };
  }
  return {
    ...placeOf(title),
    text: supporters[0].name,
    item,
    skin,
    level: level.value,
    artefacts: [],
    totals: {},
    isSure: distance <= EXACT && level.isSure,
  };
}

/**
 * A title that no item has. Null if it's an artefact, or only a patch of a picture: real text
 * has a "+N", or letters that two readings agree on.
 */
function describeUnknown(
  title: Title,
  readings: TitleReading[],
  vocabulary: Vocabulary,
): Found | null {
  const hasLevel = withSuffix(readings).length > 0;
  const level = hasLevel ? voteLevel(readings).value : 0;
  const isAgreed = (reading: TitleReading) =>
    reading.key.length >= 3 &&
    /\p{L}/u.test(reading.key) &&
    readings.some(
      (other) =>
        other !== reading &&
        distance(reading.key, other.key) <= 0.2 * reading.key.length,
    );
  const best =
    readings.find(isAgreed) ??
    (level ? withSuffix(readings).find(({ key }) => key) : undefined);
  const [line] = title.lines;
  if (
    !best ||
    widthOf(line) < MIN_UNKNOWN_WIDTH * heightOf(line) ||
    matchArtefact(readings, vocabulary.artefacts).match
  ) {
    return null;
  }
  return {
    ...placeOf(title),
    text: best.name,
    item: null,
    skin: null,
    level,
    artefacts: [],
    totals: {},
    isSure: false,
  };
}

const countRows = ({ artefacts, totals }: Found) =>
  artefacts.length + Object.keys(totals).length;

/** The same item is often shown both in its slot and on an open card. */
function mergeRepeated(titles: Found[]): Found[] {
  const merged: Found[] = [];
  for (const title of titles) {
    const known = merged.find(
      ({ item, level }) =>
        item &&
        item.id === title.item?.id &&
        (level === title.level || level === null || title.level === null),
    );
    if (!known) {
      merged.push(title);
      continue;
    }
    if (known.level === null || (title.isSure && known.level === title.level)) {
      known.level = title.level;
      known.isSure = title.isSure;
    }
    // Two open cards of one container can be two containers, so their lists don't mix.
    if (countRows(title) > countRows(known)) {
      known.artefacts = title.artefacts;
      known.totals = title.totals;
    }
  }
  return merged;
}

export async function readGear(
  image: Pixels,
  recognise: Recognise,
  vocabulary: Vocabulary,
): Promise<ReadScreenshot> {
  const reader = createLineReader(image, recognise);
  const readRows = createRowReader(reader, vocabulary.artefacts);

  async function readTitle(
    title: Title,
    languages?: Languages,
  ): Promise<TitleResult> {
    const all = title.underline ? SLOT_PASSES : CARD_PASSES;
    const readings: TitleReading[] = [];
    let match: TitleResult["match"] = null;
    for (const pass of languages ? all.slice(0, 2) : all) {
      readings.push(await reader.readName(title.lines, pass, languages, title));
      match = matchItem(readings, title, vocabulary).match;
      if (!match || match.distance > EXACT) continue;
      const { supporters } = match;
      if (withSuffix(supporters).length === 0 || voteLevel(supporters).isSure) {
        break;
      }
    }
    return { title, readings, match };
  }

  const { titles, rest } = findTitles(image, findLines(image));
  const rows = findRows(rest);
  const inRows = new Set(rows.flatMap(({ left, right }) => [left, right]));
  const found = new Map<Title, Found>();

  let unread: TitleResult[] = [];
  for (const title of titles) {
    const result = await readTitle(title);
    const { readings, match } = result;
    if (match) found.set(title, describeItem(title, readings, match));
    else if (describeUnknown(title, readings, vocabulary)) unread.push(result);
  }
  // Little else than its list tells the title of an inspected item from any other white text.
  for (const title of findWhiteTitles(image)) {
    const hasRows = rows.some(
      ({ left, right }) =>
        titleAbove(left, [title]) &&
        title.bar &&
        right.x1 <= title.bar.x1 + listWidth(title.bar),
    );
    const result = await readTitle(title);
    if (result.match) {
      found.set(title, describeItem(title, result.readings, result.match));
    } else if (hasRows) unread.push(result);
    if (result.match || hasRows) titles.push(title);
  }
  for (const languages of ["eng", "rus"] as const) {
    const still: TitleResult[] = [];
    for (const result of unread) {
      const { title, readings, match } = await readTitle(
        result.title,
        languages,
      );
      if (match) found.set(title, describeItem(title, readings, match));
      else still.push(result);
    }
    unread = still;
  }
  for (const { title, readings } of unread) {
    const unknown = describeUnknown(title, readings, vocabulary);
    if (unknown) found.set(title, unknown);
  }

  for (const [title, card] of found) {
    if (card.item && !holdsArtefacts(card.item.kind)) continue;
    const isOn = (left: Line) => titleAbove(left, titles) === title;
    const own = rows.filter(({ left }) => isOn(left));
    if (own.length === 0) continue;
    const start = median(own.map(({ left }) => left.x0));
    const end = median(own.map(({ right }) => right.x1));
    const short = rest
      .filter(
        (line) =>
          !inRows.has(line) && Math.abs(line.x0 - start) <= 2 && isOn(line),
      )
      .flatMap((line) => findShortValue(image, line, end) ?? []);
    Object.assign(card, await readRows([...own, ...short]));
  }

  // A title whose bar or thin line is covered can still be recognised by its "| +15".
  for (const line of rest) {
    if (inRows.has(line) || !findDivider(line)) continue;
    const title = { hue: line.hue, lines: [line], bar: null, underline: null };
    const { readings, match } = await readTitle(title);
    if (!match || match.distance > EXACT) continue;
    const read = describeItem(title, readings, match);
    if (read.level) found.set(title, { ...read, isSure: false });
  }

  const ordered = [...found.values()].sort((a, b) => a.y - b.y || a.x - b.x);
  return {
    titles: mergeRepeated(ordered).map(
      ({ text, item, skin, level, artefacts, totals, isSure }) => ({
        text,
        item,
        skin,
        level,
        artefacts,
        totals,
        isSure,
      }),
    ),
    owner: await readOwner(image, titles, recognise, vocabulary.players),
  };
}
