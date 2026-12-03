// From what was read to a name that really exists. All names are known, so a reading may have
// mistakes. But "АК-15" and "АК-12" are different rifles: a digit never turns into another
// one, short names allow only lookalikes, and the next best name must be clearly worse.

/** Characters that look alike in the game's font, in texts that foldText() has prepared. */
const LOOKALIKES: [cost: number, pairs: string][] = [
  [0.1, "0o 1i 1l il 3з 6б ий"],
  [0.3, "5s 8b 6b бb gc g6 2z 4ч шw щw шщ цu иu пn hn лn иn гr зэ 3э 9g"],
];
const LOOKALIKE_COSTS = new Map(
  LOOKALIKES.flatMap(([cost, pairs]) =>
    pairs.split(" ").flatMap(([a, b]): [string, number][] => [
      [a + b, cost],
      [b + a, cost],
    ]),
  ),
);

const isDigit = (char: string) => char >= "0" && char <= "9";
const extraCost = (char: string) => (isDigit(char) ? 1.5 : 1);
const replaceCost = (a: string, b: string) =>
  a === b
    ? 0
    : (LOOKALIKE_COSTS.get(a + b) ?? (isDigit(a) && isDigit(b) ? 2 : 1));

/** How many mistakes are between two folded texts. If `isCut`, the name may go on after the reading ends. */
export function distance(read: string, name: string, isCut = false) {
  const row = [0];
  for (const char of name) row.push(row[row.length - 1] + extraCost(char));
  for (const char of read) {
    let diagonal = row[0];
    row[0] += extraCost(char);
    for (let j = 1; j <= name.length; j++) {
      const above = row[j];
      row[j] = Math.min(
        above + extraCost(char),
        row[j - 1] + extraCost(name[j - 1]),
        diagonal + replaceCost(char, name[j - 1]),
      );
      diagonal = above;
    }
  }
  return isCut ? Math.min(...row) : row[name.length];
}

/** The most mistakes allowed in a name of this length. */
const maxDistance = (length: number) => {
  if (length <= 4) return 0.35;
  if (length <= 6) return 0.7;
  if (length <= 9) return 1.2;
  return length <= 14 ? 2 : 3;
};
/** How much worse the next best name has to be. */
const MARGIN = 0.8;
/** A title the game cut off must still show this many characters. */
const MIN_CUT_LENGTH = 8;
const MAX_LENGTH_DIFFERENCE = 4;

/** Something that can be read, under one of its names. The name is folded. */
export type Name<T> = { key: string; value: T };

/** One reading of a text. `isCut` if the game ended it with ".." because it was too long. */
export type Reading = { key: string; isCut?: boolean };

export type Match<T, R> = {
  value: T;
  distance: number;
  /** The readings that agree. */
  supporters: R[];
};

function distanceTo({ key, isCut }: Reading, name: string) {
  if (isCut && key.length >= MIN_CUT_LENGTH) {
    return name.length < key.length - 2 ? Infinity : distance(key, name, true);
  }
  return Math.abs(key.length - name.length) > MAX_LENGTH_DIFFERENCE
    ? Infinity
    : distance(key, name);
}

/**
 * What several readings of the same text mean, if at least two of them agree. A name is as far
 * away as its second-best reading, so that a single lucky or unlucky one decides nothing.
 * `closest` is the best guess even if it's too far away.
 */
export function matchReadings<T, R extends Reading>(
  readings: R[],
  names: Name<T>[],
  {
    idOf,
    accepts = () => true,
  }: {
    /** Names of the same thing don't compete. */
    idOf: (value: T) => unknown;
    /** Whether a reading can be that thing at all. */
    accepts?: (value: T, reading: R) => boolean;
  },
): { match: Match<T, R> | null; closest: Match<T, R> | null } {
  const usable = readings.filter(({ key }) => key);
  if (usable.length === 0) return { match: null, closest: null };

  const best = new Map<unknown, Match<T, R> & { limit: number }>();
  for (const { key, value } of names) {
    const distances = usable.map((reading) =>
      accepts(value, reading) ? distanceTo(reading, key) : Infinity,
    );
    const second = [...distances].sort((a, b) => a - b)[
      Math.min(1, usable.length - 1)
    ];
    const known = best.get(idOf(value));
    if (second === Infinity || (known && known.distance <= second)) continue;
    const limit = maxDistance(key.length);
    best.set(idOf(value), {
      value,
      distance: second,
      limit,
      supporters: usable.filter((_, i) => distances[i] <= limit),
    });
  }

  const [closest, next] = [...best.values()].sort(
    (a, b) => a.distance - b.distance,
  );
  const isMatch =
    closest &&
    closest.distance <= closest.limit &&
    closest.supporters.length >= 2 &&
    !(next && next.distance < closest.distance + MARGIN);
  return { match: isMatch ? closest : null, closest: closest ?? null };
}

/** The value that at least two readings agree on. `isSure` if none of them differs. */
export function vote<T>(values: (T | null)[]): {
  value: T | null;
  isSure: boolean;
} {
  const counts = new Map<T, number>();
  for (const value of values) {
    if (value !== null) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  const [first, next] = [...counts].sort((a, b) => b[1] - a[1]);
  if (!first || first[1] < 2 || next?.[1] === first[1]) {
    return { value: null, isSure: false };
  }
  return { value: first[0], isSure: !next };
}
