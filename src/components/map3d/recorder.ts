import type { Placed, Pose, ToBrowser } from "@/lib/map3d/field";
import {
  MAX_RECORDED_EVENTS,
  MAX_RECORDING_SECONDS,
  MAX_SAMPLE_NUMBERS,
  toSample,
  type RecordedEvent,
  type RecordedMessage,
  type Recording,
  type Track,
} from "@/lib/map3d/recording";

const SAMPLE_EVERY_SECONDS = 0.25;

export type Recorded = {
  key: string;
  name: string;
  number: number;
  /** Null if they aren't on the map. */
  pose: Pose | null;
};

type Follow = {
  track: Track;
  /** The last sample, without its time. */
  last: string;
  lastTime: number;
};

/** Writes down where everyone goes and what they do. */
export class Recorder {
  seconds = 0;
  private sampledAt = -Infinity;
  private numbers = 0;
  private readonly followed = new Map<string, Follow>();
  private readonly events: RecordedEvent[] = [];

  constructor(private readonly placed: Placed[]) {}

  get isFull() {
    return (
      this.seconds >= MAX_RECORDING_SECONDS ||
      this.numbers >= MAX_SAMPLE_NUMBERS ||
      this.events.length >= MAX_RECORDED_EVENTS
    );
  }

  update(seconds: number, everyone: () => Recorded[]) {
    this.seconds += seconds;
    if (this.seconds - this.sampledAt < SAMPLE_EVERY_SECONDS) return;
    const before = this.sampledAt;
    this.sampledAt = this.seconds;
    const here = everyone();
    for (const person of here) this.sample(person, before);
    // Those who have left.
    for (const [key, { track }] of this.followed) {
      if (here.some((person) => person.key === key)) continue;
      const { name, number } = track;
      this.sample({ key, name, number, pose: null }, before);
    }
  }

  private sample({ key, name, number, pose }: Recorded, before: number) {
    let follow = this.followed.get(key);
    if (!follow) {
      if (!pose) return;
      const track = { name, number, samples: [] };
      follow = { track, last: "", lastTime: 0 };
      this.followed.set(key, follow);
    }
    // The first frame may take long, and they were here from the very start.
    const now = before < 0 ? 0 : this.seconds;
    const [time, ...state] = toSample(now, pose);
    const text = state.join();
    if (text === follow.last) return;
    const { samples } = follow.track;
    if (follow.last && follow.lastTime < before) {
      // They stood until the sample before this one, and didn't glide here all that time.
      const stood = follow.last.split(",").map(Number);
      this.push(samples, [Math.round(before * 10), ...stood]);
    }
    this.push(samples, [time, ...state]);
    follow.last = text;
    follow.lastTime = this.seconds;
  }

  private push(samples: number[], sample: number[]) {
    samples.push(...sample);
    this.numbers += sample.length;
  }

  add(message: ToBrowser) {
    const recorded = toRecorded(message);
    if (!recorded) return;
    const time = Math.round(this.seconds * 100) / 100;
    this.events.push({ time, message: recorded });
  }

  finish(): Recording {
    return {
      seconds: Math.max(0.1, Math.round(this.seconds * 10) / 10),
      placed: this.placed,
      tracks: [...this.followed.values()].map(({ track }) => track),
      events: this.events.slice(0, MAX_RECORDED_EVENTS),
    };
  }
}

function toRecorded(message: ToBrowser): RecordedMessage | null {
  switch (message.t) {
    case "put":
    case "remove":
    case "throw":
    case "ping":
      return message;
    case "loaded":
      return { t: "loaded", placed: message.layout.placed };
    // Somebody connected again: what stands may be different now.
    case "welcome":
      return { t: "loaded", placed: message.placed };
    default:
      return null;
  }
}
