import type { SquadTemplate } from "@/lib/settings/settings";

export type Squad = {
  id: string;
  name: string;
  size: number;
  players: string[];
};

export type Lineup = {
  event: string;
  squads: Squad[];
  absentReason: { name: string; reason: string }[];
  absentNo: string[];
  /** Players from outside the clan, added by name. */
  guests: string[];
};

export type LineupLocation =
  | { kind: "pool" }
  | { kind: "reason" }
  | { kind: "no" }
  | { kind: "squad"; id: string };

export const POOL: LineupLocation = { kind: "pool" };
export const REASON: LineupLocation = { kind: "reason" };
export const NO_REASON: LineupLocation = { kind: "no" };

const DEFAULT_SQUAD_SIZE = 5;
const DEFAULT_EVENT = "Сбор";

export const MAX_SQUADS = 30;
export const MAX_GUESTS = 100;

const LIMITS = {
  event: 80,
  squadName: 40,
  playerName: 40,
  reason: 200,
  squads: MAX_SQUADS,
  squadSize: 20,
  guests: MAX_GUESTS,
  absent: 200,
};

export function lineupFromTemplate(template: SquadTemplate): Lineup {
  return {
    event: DEFAULT_EVENT,
    squads: template.squads.map((squad, i) => ({
      ...squad,
      id: `s${i + 1}`,
      players: [],
    })),
    absentReason: [],
    absentNo: [],
    guests: [],
  };
}

export function sameLocation(a: LineupLocation, b: LineupLocation) {
  if (a.kind !== b.kind) return false;
  return a.kind !== "squad" || a.id === (b as { id: string }).id;
}

/** The first of s1, s2, … that isn't taken, which it then takes. */
function freeId(taken: Set<string>) {
  let n = 1;
  while (taken.has(`s${n}`)) n += 1;
  taken.add(`s${n}`);
  return `s${n}`;
}

export function newSquad(squads: Squad[]): Squad {
  return {
    id: freeId(new Set(squads.map(({ id }) => id))),
    name: "Новый отряд",
    size: DEFAULT_SQUAD_SIZE,
    players: [],
  };
}

export function placedPlayers(lineup: Lineup) {
  return new Set([
    ...lineup.squads.flatMap(({ players }) => players),
    ...lineup.absentReason.map(({ name }) => name),
    ...lineup.absentNo,
  ]);
}

export type MoveResult = { lineup?: Lineup; message?: string };

/** With `swapWith` set, the player was dropped onto that player rather than onto the list. */
export function movePlayer(
  lineup: Lineup,
  name: string,
  from: LineupLocation,
  target: LineupLocation,
  swapWith?: string,
): MoveResult {
  const squads = lineup.squads.map((squad) => ({
    ...squad,
    players: [...squad.players],
  }));
  let absentReason = lineup.absentReason.map((entry) => ({ ...entry }));
  let absentNo = [...lineup.absentNo];
  const squadAt = (location: LineupLocation) =>
    location.kind === "squad"
      ? squads.find(({ id }) => id === location.id)
      : undefined;

  if (sameLocation(from, target)) {
    const squad = squadAt(target);
    if (!squad || !swapWith || swapWith === name) return {};
    const i = squad.players.indexOf(name);
    const j = squad.players.indexOf(swapWith);
    if (i < 0 || j < 0) return {};
    squad.players[i] = swapWith;
    squad.players[j] = name;
    return { lineup: { ...lineup, squads } };
  }

  const removeFromSource = () => {
    const source = squadAt(from);
    if (source) source.players = source.players.filter((n) => n !== name);
    if (from.kind === "reason") {
      absentReason = absentReason.filter((entry) => entry.name !== name);
    }
    if (from.kind === "no") absentNo = absentNo.filter((n) => n !== name);
  };

  if (target.kind === "squad") {
    const squad = squadAt(target);
    if (!squad || squad.players.includes(name)) return {};

    if (squad.players.length >= squad.size) {
      if (!swapWith) {
        return {
          message: `В отряде «${squad.name}» уже ${squad.size} из ${squad.size}. Перетащите ник прямо на игрока, чтобы поменять местами`,
        };
      }
      removeFromSource();
      squad.players[squad.players.indexOf(swapWith)] = name;
      squadAt(from)?.players.push(swapWith);
      if (from.kind === "reason") {
        absentReason.push({ name: swapWith, reason: "" });
      }
      if (from.kind === "no") absentNo.push(swapWith);
    } else {
      removeFromSource();
      const index = swapWith ? squad.players.indexOf(swapWith) : -1;
      if (index >= 0) squad.players.splice(index, 0, name);
      else squad.players.push(name);
    }
  } else if (target.kind === "reason") {
    if (absentReason.some((entry) => entry.name === name)) return {};
    removeFromSource();
    absentReason.push({ name, reason: "" });
  } else if (target.kind === "no") {
    if (absentNo.includes(name)) return {};
    removeFromSource();
    absentNo.push(name);
  } else {
    removeFromSource();
  }

  return { lineup: { ...lineup, squads, absentReason, absentNo } };
}

/** The first player of a squad leads it. */
export const leaderOf = (squad: Squad): string | undefined => squad.players[0];

/** Puts `name` first in the squad, the others keeping their order. */
export function makeLeader(lineup: Lineup, squadId: string, name: string) {
  return {
    ...lineup,
    squads: lineup.squads.map((squad) =>
      squad.id === squadId && squad.players.includes(name)
        ? {
            ...squad,
            players: [name, ...squad.players.filter((other) => other !== name)],
          }
        : squad,
    ),
  };
}

/**
 * Squads with the same name keep their players; everyone else returns to the pool. A squad is
 * kept once at most, as a template can repeat a name.
 */
export function applyTemplate(lineup: Lineup, template: SquadTemplate): Lineup {
  const unused = [...lineup.squads];
  const kept = template.squads.map(({ name }) => {
    const index = unused.findIndex((squad) => squad.name === name);
    return index >= 0 ? unused.splice(index, 1)[0] : undefined;
  });
  // A new squad doesn't take the id of one that is dropped here.
  const taken = new Set(lineup.squads.map(({ id }) => id));
  return {
    ...lineup,
    squads: template.squads.map(({ name, size }, i) => ({
      id: kept[i]?.id ?? freeId(taken),
      name,
      size,
      players: kept[i]?.players.slice(0, size) ?? [],
    })),
  };
}

const isText = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.length <= max;

const isPlayerName = (value: unknown): value is string =>
  isText(value, LIMITS.playerName) && value.trim().length > 0;

/** Checks data from the browser or the database. Returns null if it is not a valid lineup. */
export function parseLineup(value: unknown): Lineup | null {
  if (typeof value !== "object" || value === null) return null;
  const { event, squads, absentReason, absentNo, guests } = value as Lineup;

  if (!isText(event, LIMITS.event)) return null;
  if (!Array.isArray(squads) || squads.length > LIMITS.squads) return null;
  if (!Array.isArray(absentReason) || !Array.isArray(absentNo)) return null;
  if (!Array.isArray(guests) || guests.length > LIMITS.guests) return null;
  if (absentReason.length + absentNo.length > LIMITS.absent) return null;
  if (!guests.every(isPlayerName) || !absentNo.every(isPlayerName)) return null;

  const cleanSquads: Squad[] = [];
  for (const squad of squads) {
    const { id, name, size, players } = squad ?? {};
    if (!isText(id, LIMITS.squadName) || !id) return null;
    if (!isText(name, LIMITS.squadName)) return null;
    if (!Number.isInteger(size) || size < 1 || size > LIMITS.squadSize) {
      return null;
    }
    if (!Array.isArray(players) || players.length > size) return null;
    if (!players.every(isPlayerName)) return null;
    cleanSquads.push({ id, name, size, players });
  }
  if (new Set(cleanSquads.map(({ id }) => id)).size !== cleanSquads.length) {
    return null;
  }

  const cleanReasons: Lineup["absentReason"] = [];
  for (const entry of absentReason) {
    if (!isPlayerName(entry?.name) || !isText(entry?.reason, LIMITS.reason)) {
      return null;
    }
    cleanReasons.push({ name: entry.name, reason: entry.reason });
  }

  const placed = [
    ...cleanSquads.flatMap(({ players }) => players),
    ...cleanReasons.map(({ name }) => name),
    ...absentNo,
  ];
  if (new Set(placed).size !== placed.length) return null;

  return {
    event: event.trim() || DEFAULT_EVENT,
    squads: cleanSquads,
    absentReason: cleanReasons,
    absentNo,
    guests,
  };
}
