import type { Vector3 } from "three";

const SECONDS = 0.28;
/** At this distance it is half as loud. */
const HALF_METRES = 14;
const LOUDNESS = 0.32;
/** More at once are only noise. */
const MOST_AT_ONCE = 24;

/** Shots, made of noise: the sounds of the game are its own. */
export class ShotSound {
  private context: AudioContext | null = null;
  private out: AudioNode | null = null;
  private noise: AudioBuffer | null = null;
  private playing = 0;

  /** `right` is from -1 to 1: on which side of the listener it is. */
  play(at: Vector3, listener: Vector3, right: number, isBlast = false) {
    // Before the first click a browser plays nothing, and only complains.
    if (!navigator.userActivation?.hasBeenActive) return;
    if (this.playing >= MOST_AT_ONCE) return;
    const context = (this.context ??= new AudioContext());
    if (context.state === "suspended") void context.resume();
    this.out ??= this.createOut(context);
    this.noise ??= this.createNoise(context);

    const metres = at.distanceTo(listener);
    const source = context.createBufferSource();
    source.buffer = this.noise;
    // Slower it is lower and longer, as something larger.
    const pitch = isBlast ? 0.3 : 0.9;
    source.playbackRate.value = pitch + Math.random() * pitch * 0.2;
    // From afar only the low part is left.
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 700 + 6500 / (1 + metres / 20);
    const gain = context.createGain();
    const loudness = isBlast ? LOUDNESS * 2.4 : LOUDNESS;
    const half = isBlast ? HALF_METRES * 2 : HALF_METRES;
    gain.gain.value = loudness / (1 + metres / half);
    const side = context.createStereoPanner();
    side.pan.value = Math.min(1, Math.max(-1, right)) * 0.8;
    source.connect(filter).connect(gain).connect(side).connect(this.out);
    this.playing++;
    source.onended = () => {
      this.playing--;
      side.disconnect();
    };
    // As late as sound is, but not so late that it seems to be another shot.
    source.start(context.currentTime + Math.min(metres / 340, 0.4));
  }

  /** A short tick for the one who has hit somebody. */
  playHit() {
    const { context } = this;
    if (!context || !this.out) return;
    const tone = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    tone.frequency.setValueAtTime(1900, now);
    tone.frequency.exponentialRampToValueAtTime(900, now + 0.05);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    tone.connect(gain).connect(this.out);
    tone.start(now);
    tone.stop(now + 0.07);
    tone.onended = () => gain.disconnect();
  }

  /** Many together don't get louder and louder. */
  private createOut(context: AudioContext) {
    const limiter = context.createDynamicsCompressor();
    limiter.connect(context.destination);
    return limiter;
  }

  private createNoise(context: AudioContext) {
    const { sampleRate } = context;
    const noise = context.createBuffer(1, sampleRate * SECONDS, sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      const time = i / sampleRate;
      const crack = (Math.random() * 2 - 1) * Math.exp(-time * 55);
      const tail = (Math.random() * 2 - 1) * Math.exp(-time * 16) * 0.28;
      const thump = Math.sin(time * 2 * Math.PI * 95) * Math.exp(-time * 28);
      samples[i] = crack * 0.8 + tail + thump * 0.6;
    }
    return noise;
  }

  dispose() {
    void this.context?.close().catch(() => {});
    this.context = null;
  }
}
