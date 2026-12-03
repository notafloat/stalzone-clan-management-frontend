import { foldText } from "@/lib/fold";
import { findCardValues, findLinedTexts } from "./layout";
import { distance, matchReadings, vote, type Name } from "./match";
import {
  brightInk,
  heightOf,
  padded,
  toPicture,
  type Box,
  type Pixels,
} from "./pixels";
import type { Recognise } from "./recognise";
import type { Title } from "./titles";

/** The owner's nickname as read, and the player it belongs to. */
export type Owner = { read: string; name: string | null };

/** `levels`: the brightness that is no text at all, and the one that is full text. */
type Pass = { height: number; levels: [number, number] };

const GREY_PASS: Pass = { height: 40, levels: [45, 130] };
const NAME_PASSES: Pass[] = [
  { height: 40, levels: [50, 240] },
  { height: 52, levels: [50, 240] },
  GREY_PASS,
  { height: 52, levels: [40, 180] },
];
const GAMMA = 0.9;
const MAX_LINED_TEXTS = 12;

const matchPlayer = (texts: string[], players: Name<string>[]) =>
  matchReadings(
    texts.map((text) => ({ key: foldText(text) })),
    players,
    { idOf: (name) => name },
  );

/** The nickname stands next to "Владелец" on a card, or in the inventory's header. */
export async function readOwner(
  image: Pixels,
  titles: Title[],
  recognise: Recognise,
  players: Name<string>[],
): Promise<Owner | null> {
  async function read(box: Box, { height, levels }: Pass) {
    const margin = Math.max(2, Math.round(0.25 * heightOf(box)));
    const ink = brightInk(image, padded(box, margin), levels);
    const picture = toPicture(ink, height / heightOf(box), GAMMA);
    return (await recognise(picture, "rus+eng")).trim();
  }
  async function says(box: Box, word: string) {
    const text = await read(box, GREY_PASS);
    return distance(foldText(text), foldText(word)) <= 2;
  }
  async function readName(box: Box): Promise<Owner | null> {
    const texts: string[] = [];
    for (const pass of NAME_PASSES) {
      const text = await read(box, pass);
      if (text) texts.push(text);
    }
    if (texts.length === 0) return null;
    return {
      read: vote(texts).value ?? texts[0],
      name: matchPlayer(texts, players).match?.value ?? null,
    };
  }

  for (const { bar, lines } of titles) {
    if (!bar) continue;
    for (const { label, value } of findCardValues(image, lines[0], bar)) {
      if (!(await says(label, "Владелец"))) continue;
      const owner = await readName(value);
      if (owner) return owner;
    }
  }

  const known = titles.flatMap(({ underline }) => underline ?? []);
  const texts = findLinedTexts(image, known).slice(0, MAX_LINED_TEXTS);
  for (const { first, last } of texts) {
    const { closest } = matchPlayer([await read(first, GREY_PASS)], players);
    const isPlayer = closest !== null && closest.distance <= 1;
    if (!isPlayer && !(last && (await says(last, "Счет")))) continue;
    const owner = await readName(first);
    if (owner && (owner.name || !isPlayer)) return owner;
  }
  return null;
}
