import {
  isNumber,
  MAX_PLACED,
  MOVES,
  parsePlaced,
  parsePlacedList,
  parseThrow,
  STANCES,
  type Placed,
  type Pose,
  type Throw,
  type Vec3,
} from "./field";

/** What happened on the map besides the walking. A part of what the live service sends. */
export type RecordedMessage =
  | { t: "put"; placed: Placed }
  | { t: "remove"; ids: string[] }
  | { t: "loaded"; placed: Placed[] }
  | { t: "throw"; thrown: Throw }
  | { t: "ping"; at: Vec3; by: string };

/** `time` is in seconds from the start. */
export type RecordedEvent = { time: number; message: RecordedMessage };

export type Track = {
  name: string;
  /** Picks a colour. */
  number: number;
  /**
   * One after another: tenths of a second, x, y and z in tenths of a metre, yaw and pitch in
   * degrees, and the state. Whole numbers, as thousands of them are saved.
   */
  samples: number[];
};

export type Recording = {
  /** Its length. */
  seconds: number;
  /** What stood when it began. */
  placed: Placed[];
  tracks: Track[];
  events: RecordedEvent[];
};

export const SAMPLE_SIZE = 7;
export const MAX_RECORDING_SECONDS = 15 * 60;
/** Together with the rest it has to stay under the 1 MB limit on server action requests. */
export const MAX_SAMPLE_NUMBERS = 250_000;
export const MAX_RECORDED_EVENTS = 1000;
const MAX_TRACKS = 80;

const AWAY = STANCES.length;
const GONE = AWAY + 1;
/** Then what the body does besides standing, crouching and lying. */
const FIRST_MOVE = GONE + 1;
const DEGREES = 180 / Math.PI;

/** Null for somebody who isn't on the map any more. */
export function toSample(time: number, pose: Pose | null): number[] {
  const tenths = Math.round(time * 10);
  if (!pose) return [tenths, 0, 0, 0, 0, 0, GONE];
  const { at, yaw, pitch, stance, isAway, move } = pose;
  const state = move
    ? FIRST_MOVE + MOVES.indexOf(move)
    : STANCES.indexOf(stance);
  return [
    tenths,
    ...at.map((value) => Math.round(value * 10)),
    Math.round((yaw * DEGREES) % 360),
    Math.round(pitch * DEGREES),
    isAway ? AWAY : state,
  ];
}

/**
 * For saving: each sample as the change since the one before it. Those are short numbers, so a
 * recording takes less than half as much.
 */
export const packRecording = (recording: Recording) =>
  mapSamples(recording, (samples) =>
    samples.map((value, i) => value - (samples[i - SAMPLE_SIZE] ?? 0)),
  );

export const unpackRecording = (recording: Recording) =>
  mapSamples(recording, (changes) => {
    const samples: number[] = [];
    changes.forEach((change, i) => {
      samples.push(change + (samples[i - SAMPLE_SIZE] ?? 0));
    });
    return samples;
  });

const mapSamples = (
  recording: Recording,
  change: (samples: number[]) => number[],
): Recording => ({
  ...recording,
  tracks: recording.tracks.map((track) => ({
    ...track,
    samples: change(track.samples),
  })),
});

const countSamples = ({ samples }: Track) => samples.length / SAMPLE_SIZE;

/** Where a player was, between the two closest samples. Null if they weren't on the map. */
export function poseAt(track: Track, time: number): Pose | null {
  const { samples } = track;
  const tenths = time * 10;
  let low = 0;
  let high = countSamples(track) - 1;
  if (high < 0 || samples[0] > tenths) return null;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (samples[middle * SAMPLE_SIZE] <= tenths) low = middle;
    else high = middle - 1;
  }
  const from = samples.slice(low * SAMPLE_SIZE, (low + 1) * SAMPLE_SIZE);
  const state = from[6];
  if (state === GONE) return null;
  let to = samples.slice((low + 1) * SAMPLE_SIZE, (low + 2) * SAMPLE_SIZE);
  if (to.length < SAMPLE_SIZE || to[6] === GONE) to = from;
  const share =
    to[0] > from[0] ? Math.min(1, (tenths - from[0]) / (to[0] - from[0])) : 0;
  const between = (index: number) =>
    from[index] + (to[index] - from[index]) * share;
  const turn = ((((to[4] - from[4]) % 360) + 540) % 360) - 180;
  const move = MOVES[state - FIRST_MOVE];
  return {
    at: [between(1) / 10, between(2) / 10, between(3) / 10],
    yaw: (from[4] + turn * share) / DEGREES,
    pitch: between(5) / DEGREES,
    stance: move === "back" ? "prone" : (STANCES[state] ?? "stand"),
    isAway: state === AWAY,
    ...(move && { move }),
  };
}

function parseTrack(value: unknown): Track | null {
  const { name, number, samples } = (value ?? {}) as Track;
  const isValid =
    typeof name === "string" &&
    name.length <= 60 &&
    Number.isInteger(number) &&
    number >= 0 &&
    Array.isArray(samples) &&
    samples.length % SAMPLE_SIZE === 0 &&
    samples.every((part) => Number.isInteger(part) && isNumber(part, 1e6));
  return isValid ? { name, number, samples } : null;
}

function parseEvent(value: unknown): RecordedEvent | null {
  const { time, message } = (value ?? {}) as RecordedEvent;
  if (!isNumber(time, MAX_RECORDING_SECONDS) || time < 0) return null;
  const by = (from: unknown) =>
    typeof from === "string" ? from.slice(0, 60) : "";
  switch (message?.t) {
    case "put": {
      const placed = parsePlaced(message.placed);
      return (
        placed && {
          time,
          message: { t: "put", placed: { ...placed, by: "" } },
        }
      );
    }
    case "remove": {
      const { ids } = message;
      const isValid =
        Array.isArray(ids) &&
        ids.length <= MAX_PLACED &&
        ids.every((id) => typeof id === "string" && id.length <= 40);
      return isValid ? { time, message: { t: "remove", ids } } : null;
    }
    case "loaded":
      return {
        time,
        message: { t: "loaded", placed: parsePlacedList(message.placed) },
      };
    case "throw": {
      const thrown = parseThrow(message.thrown);
      return (
        thrown && {
          time,
          message: {
            t: "throw",
            thrown: { ...thrown, by: by(message.thrown.by) },
          },
        }
      );
    }
    case "ping": {
      const { at } = message;
      const isValid =
        Array.isArray(at) &&
        at.length === 3 &&
        at.every((part) => isNumber(part, 5000));
      return isValid
        ? { time, message: { t: "ping", at, by: by(message.by) } }
        : null;
    }
    default:
      return null;
  }
}

export function parseRecording(value: unknown): Recording | null {
  const { seconds, placed, tracks, events } = (value ?? {}) as Recording;
  if (
    !isNumber(seconds, MAX_RECORDING_SECONDS + 1) ||
    seconds <= 0 ||
    !Array.isArray(tracks) ||
    tracks.length > MAX_TRACKS ||
    !Array.isArray(events) ||
    events.length > MAX_RECORDED_EVENTS
  ) {
    return null;
  }
  const parsedTracks = tracks.map(parseTrack);
  const parsedEvents = events.map(parseEvent);
  if (parsedTracks.includes(null) || parsedEvents.includes(null)) return null;
  const kept = parsedTracks as Track[];
  const numbers = kept.reduce((sum, { samples }) => sum + samples.length, 0);
  if (numbers > MAX_SAMPLE_NUMBERS + MAX_TRACKS * SAMPLE_SIZE * 2) return null;
  return {
    seconds,
    placed: parsePlacedList(placed),
    tracks: kept,
    events: parsedEvents as RecordedEvent[],
  };
}
