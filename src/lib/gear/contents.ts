// Shared with client components: must not import server-only modules.
import type { ArtefactEntry } from "./gear";
import { listTotals, type Totals } from "./properties";

/** What is in a container or backpack, and what it adds up to. Both are empty if unknown. */
export type Contents = { artefacts: ArtefactEntry[]; totals: Totals };

export const NO_CONTENTS = { artefacts: [], totals: {} } satisfies Contents;

const isSameArtefact = (a: ArtefactEntry, b: ArtefactEntry) =>
  a.itemId === b.itemId && a.level === b.level;

/** Whether one list is what could be seen of the other: some neighbouring rows of it. */
const isPartOf = (part: ArtefactEntry[], all: ArtefactEntry[]) =>
  all.some((_, start) =>
    part.every((artefact, i) => {
      const other = all.at(start + i);
      return start + i < all.length && other && isSameArtefact(artefact, other);
    }),
  );

const isSameList = (a: ArtefactEntry[], b: ArtefactEntry[]) =>
  a.length === 0 || b.length === 0 || isPartOf(a, b) || isPartOf(b, a);

/**
 * What is known after another screenshot of the same container. Its card scrolls, so each may
 * show only a part: if they don't contradict each other, they add up. Otherwise the player has
 * changed the artefacts, and what was known before no longer holds.
 */
export function mergeContents(known: Contents, seen: Contents): Contents {
  const isUnchanged =
    isSameList(known.artefacts, seen.artefacts) &&
    listTotals(seen.totals).every(
      ({ id, value }) => (known.totals[id] ?? value) === value,
    );
  if (isUnchanged) {
    return {
      artefacts:
        known.artefacts.length > seen.artefacts.length
          ? known.artefacts
          : seen.artefacts,
      totals: { ...known.totals, ...seen.totals },
    };
  }
  return {
    artefacts: seen.artefacts.length > 0 ? seen.artefacts : known.artefacts,
    totals: seen.totals,
  };
}
