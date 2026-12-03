// Shared with client components: must not import server-only modules.
import {
  ARTEFACT_GRADES,
  canUpgrade,
  holdsArtefacts,
  MAX_ARTEFACTS,
  MAX_GEAR_LEVEL,
  type ArtefactEntry,
  type ArtefactGrade,
  type DraftArtefact,
  type GearKind,
} from "./gear";
import { isPropertyId, MAX_TOTAL, roundTotal, type Totals } from "./properties";

export type GearEntry = {
  itemId: string;
  level: number;
  /** Only containers and backpacks have any, as with the totals. */
  artefacts: ArtefactEntry[];
  totals: Totals;
};

/** An item while it's being entered. Null is a level that still has to be chosen. */
export type DraftGear = {
  id: string;
  level: number | null;
  artefacts: DraftArtefact[];
  totals: Totals;
};

/** What gets saved, or null if a level is missing. */
export function toEntry(draft: DraftGear): GearEntry | null {
  const artefacts: ArtefactEntry[] = [];
  for (const { itemId, level, grade } of draft.artefacts) {
    if (level === null) return null;
    artefacts.push({ itemId, level, grade });
  }
  const { id, level, totals } = draft;
  return level === null ? null : { itemId: id, level, artefacts, totals };
}

/** What a person changed by hand. Items in `set` become exactly that. */
export type GearChanges = { set: GearEntry[]; removed: string[] };

/** What screenshots showed of one player. */
export type ScreenshotGear = { playerUuid: string; items: GearEntry[] };

type Kinds = Map<string, GearKind>;

/** Far more than anyone carries: the game has fewer than 500 items in all. */
const MAX_ENTRIES = 100;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isLevel = (value: unknown, max = MAX_GEAR_LEVEL): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max;

const isGrade = (value: unknown): value is ArtefactGrade =>
  ARTEFACT_GRADES.some(({ id }) => id === value);

/** These parsers return null if anything is wrong, so that a save never goes through by half. */
function parseArtefacts(value: unknown, kinds: Kinds): ArtefactEntry[] | null {
  if (!Array.isArray(value) || value.length > MAX_ARTEFACTS) return null;
  const artefacts: ArtefactEntry[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) return null;
    const { itemId, level, grade } = entry;
    if (
      typeof itemId !== "string" ||
      kinds.get(itemId) !== "artefact" ||
      !isLevel(level) ||
      !isGrade(grade)
    ) {
      return null;
    }
    artefacts.push({ itemId, level, grade });
  }
  return artefacts;
}

function parseTotals(value: unknown): Totals | null {
  if (!isRecord(value)) return null;
  const totals: Totals = {};
  for (const [id, total] of Object.entries(value)) {
    if (
      !isPropertyId(id) ||
      typeof total !== "number" ||
      !(Math.abs(total) <= MAX_TOTAL)
    ) {
      return null;
    }
    totals[id] = roundTotal(total);
  }
  return totals;
}

/**
 * An item listed twice keeps its higher level and the contents with more artefacts, because a
 * player can own two of the same.
 */
export function parseEntries(value: unknown, kinds: Kinds): GearEntry[] | null {
  if (!Array.isArray(value) || value.length > MAX_ENTRIES) return null;
  const entries = new Map<string, GearEntry>();
  for (const entry of value) {
    if (!isRecord(entry) || typeof entry.itemId !== "string") return null;
    const { itemId, level } = entry;
    const kind = kinds.get(itemId);
    const artefacts = parseArtefacts(entry.artefacts, kinds);
    const totals = parseTotals(entry.totals);
    if (
      !kind ||
      kind === "artefact" ||
      !isLevel(level, canUpgrade(kind) ? MAX_GEAR_LEVEL : 0) ||
      !artefacts ||
      !totals ||
      (!holdsArtefacts(kind) &&
        (artefacts.length > 0 || Object.keys(totals).length > 0))
    ) {
      return null;
    }
    const known = entries.get(itemId);
    const hasMore = known && known.artefacts.length > artefacts.length;
    entries.set(itemId, {
      itemId,
      level: Math.max(level, known?.level ?? 0),
      artefacts: hasMore ? known.artefacts : artefacts,
      totals: hasMore ? known.totals : totals,
    });
  }
  return [...entries.values()];
}

export function parseChanges(value: unknown, kinds: Kinds): GearChanges | null {
  if (!isRecord(value)) return null;
  const set = parseEntries(value.set, kinds);
  const { removed } = value;
  if (
    !set ||
    !Array.isArray(removed) ||
    removed.length > MAX_ENTRIES ||
    !removed.every((itemId) => typeof itemId === "string")
  ) {
    return null;
  }
  return { set, removed };
}

export function parseScreenshotGear(
  value: unknown,
  kinds: Kinds,
): ScreenshotGear[] | null {
  if (!Array.isArray(value) || value.length > MAX_ENTRIES) return null;
  const parsed: ScreenshotGear[] = [];
  for (const entry of value) {
    if (!isRecord(entry) || typeof entry.playerUuid !== "string") return null;
    const items = parseEntries(entry.items, kinds);
    if (!items) return null;
    parsed.push({ playerUuid: entry.playerUuid, items });
  }
  return parsed;
}
