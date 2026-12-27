import { Group, Vector3 } from "three";
import { poseAt, type Recording } from "@/lib/map3d/recording";
import { grenadeOf } from "@/lib/map3d/field";
import { Effects, type FloorUnder } from "./effects";
import { Structures, type StructureLooks } from "./gear";
import { People } from "./people";

const PING_SECONDS = 9;

/** Plays a recording in place of what happens on the map now. */
export class Replay {
  readonly group = new Group();
  readonly structures: Structures;
  readonly people = new People();
  readonly effects: Effects;
  time = 0;
  speed = 1;
  isPlaying = true;
  /** What stands has changed, so sights and shots have to be checked again. */
  onStructures = () => {};
  /** Of the events that have been. */
  private done = 0;

  constructor(
    readonly recording: Recording,
    looks: StructureLooks,
    floorUnder: FloorUnder,
  ) {
    this.structures = new Structures(looks);
    this.effects = new Effects(floorUnder);
    this.group.add(
      this.structures.group,
      this.effects.group,
      this.people.group,
    );
    recording.tracks.forEach(({ name, number }, index) => {
      this.people.add({ id: String(index), name, number, pose: null });
    });
    this.seek(0);
  }

  update(seconds: number) {
    if (!this.isPlaying) return;
    const { recording } = this;
    this.time = Math.min(this.time + seconds * this.speed, recording.seconds);
    this.play();
    this.showPeople();
    if (this.time >= recording.seconds) this.isPlaying = false;
  }

  toggle() {
    if (!this.isPlaying && this.time >= this.recording.seconds) this.seek(0);
    this.isPlaying = !this.isPlaying;
  }

  /** Also back in time, so everything is put up anew. */
  seek(time: number) {
    this.time = Math.min(Math.max(time, 0), this.recording.seconds);
    this.done = 0;
    this.effects.clear();
    this.structures.replaceAll(this.recording.placed);
    this.onStructures();
    this.play();
    this.showPeople();
  }

  private play() {
    const { events } = this.recording;
    let hasBuilt = false;
    for (; events[this.done]?.time <= this.time; this.done++) {
      const { time, message } = events[this.done];
      const age = this.time - time;
      if (message.t === "throw") {
        const { flight, kind } = message.thrown;
        if (age < flight + grenadeOf(kind).seconds) {
          this.effects.add(message.thrown, this.time, age);
        }
      }
      if (message.t === "put") this.structures.add(message.placed);
      if (message.t === "remove") {
        for (const id of message.ids) {
          this.structures.remove(id);
          this.effects.remove(id);
        }
      }
      if (message.t === "loaded") this.structures.replaceAll(message.placed);
      hasBuilt ||= ["put", "remove", "loaded"].includes(message.t);
    }
    if (hasBuilt) this.onStructures();
  }

  private showPeople() {
    this.recording.tracks.forEach((track, index) => {
      this.people.setPose(String(index), poseAt(track, this.time));
    });
  }

  /** What was pointed at just now. */
  get pings() {
    return this.recording.events.flatMap(({ time, message }, index) =>
      message.t === "ping" &&
      time <= this.time &&
      this.time - time < PING_SECONDS
        ? [
            {
              id: `replay-ping-${index}`,
              at: new Vector3(...message.at),
              by: message.by,
            },
          ]
        : [],
    );
  }

  dispose() {
    this.people.clear();
    this.effects.dispose();
    this.structures.dispose();
  }
}
