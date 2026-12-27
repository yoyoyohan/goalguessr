import type { Edit, Track } from "./edit";
import { audio } from "./sound";

type Tune = Track & { root: number; chords: number[]; minor: boolean; kick: number[]; clap: number[]; hats: number; bass: OscillatorType; lead: number[]; wave: OscillatorType };

/**
 * Beats written in code, so there is nothing to license. Numbers in `kick`, `clap` and `lead` are sixteenths of a bar.
 * Real tracks can replace them later: all the replay needs is `bpm` and `dropBeat`.
 */
export const TUNES: Tune[] = [
  { id: "terrace", bpm: 128, dropBeat: 8, root: 55, chords: [0, -4, 3, -2], minor: true, kick: [0, 4, 8, 12], clap: [4, 12], hats: 2, bass: "sawtooth", lead: [0, 3, 6, 10, 12], wave: "sawtooth" },
  { id: "concrete", bpm: 140, dropBeat: 8, root: 49, chords: [0, 0, -4, -5], minor: true, kick: [0, 6, 10], clap: [8], hats: 1, bass: "sine", lead: [0, 8, 11, 14], wave: "square" },
  { id: "arcade", bpm: 124, dropBeat: 8, root: 58.27, chords: [0, 5, -3, 7], minor: false, kick: [0, 4, 8, 12], clap: [4, 12], hats: 2, bass: "square", lead: [0, 2, 4, 6, 8, 10, 12, 14], wave: "square" },
  { id: "carnival", bpm: 132, dropBeat: 8, root: 51.91, chords: [0, 3, -2, 5], minor: true, kick: [0, 3, 6, 8, 11, 14], clap: [4, 7, 12, 15], hats: 1, bass: "triangle", lead: [0, 3, 6, 8, 11, 14], wave: "triangle" },
  { id: "floodlit", bpm: 118, dropBeat: 8, root: 46.25, chords: [0, -4, -7, -2], minor: true, kick: [0, 8, 10], clap: [4, 12], hats: 2, bass: "sawtooth", lead: [0, 6, 12], wave: "sawtooth" },
];

/** A different one each time, but always the same one for the same goal in the same place in the day. */
export const tuneFor = (n: number) => TUNES[((n % TUNES.length) + TUNES.length) % TUNES.length];

/** Starts the music now, with the drop on `edit.drop`. Returns a function that fades it out. */
export function playTune(tune: Tune, edit: Edit): () => void {
  const a = audio();
  if (!a) return () => {};
  const { ctx, hiss } = a;
  const bus = ctx.createGain();
  const squash = new DynamicsCompressorNode(ctx, { threshold: -16, ratio: 5, attack: 0.004, release: 0.12 });
  bus.gain.value = 0.55;
  bus.connect(squash).connect(a.out);
  const start = ctx.currentTime + 0.02;
  const stops: AudioScheduledSourceNode[] = [];

  const shape = (at: number, peak: number, attack: number, length: number) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(peak, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0008, at + length);
    g.connect(bus);
    return g;
  };
  const osc = (at: number, type: OscillatorType, from: number, to: number, slide: number, peak: number, length: number, cutoff = 0) => {
    const o = new OscillatorNode(ctx, { type, frequency: from });
    o.frequency.setValueAtTime(from, at);
    if (to !== from) o.frequency.exponentialRampToValueAtTime(to, at + slide);
    const g = shape(at, peak, 0.004, length);
    if (cutoff) o.connect(new BiquadFilterNode(ctx, { type: "lowpass", frequency: cutoff, Q: 4 })).connect(g);
    else o.connect(g);
    o.start(at);
    o.stop(at + length + 0.02);
    stops.push(o);
  };
  const air = (at: number, type: BiquadFilterType, from: number, to: number, peak: number, attack: number, length: number) => {
    const s = new AudioBufferSourceNode(ctx, { buffer: hiss, loop: true });
    const f = new BiquadFilterNode(ctx, { type, frequency: from, Q: 0.8 });
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(to, at + length);
    s.connect(f).connect(shape(at, peak, attack, length));
    s.start(at);
    s.stop(at + length + 0.02);
    stops.push(s);
  };
  const kick = (at: number) => osc(at, "sine", 165, 44, 0.09, 1, 0.3);
  const clap = (at: number, peak = 0.4) => [0, 0.012, 0.026].forEach((d) => air(at + d, "bandpass", 1700, 1200, peak, 0.002, d ? 0.16 : 0.03));

  const step = edit.beat / 4;
  const note = (semis: number, octave: number) => tune.root * 2 ** (octave + semis / 12);
  const third = tune.minor ? 3 : 4;
  const drop = start + edit.drop;
  const end = start + edit.length;

  // Build-up: a filtered pad, a pulse that gets busier, a snare roll and a rising hiss.
  const lead = Math.round(edit.drop / edit.beat);
  for (let b = 0; b < lead; b++) {
    const at = start + b * edit.beat;
    const chord = tune.chords[Math.floor((b + edit.skip) / 4) % tune.chords.length];
    const open = 500 + (2600 * (b + 1)) / lead;
    if (b % 2 === 0) for (const s of [0, third, 7]) osc(at, "sawtooth", note(chord + s, 2), note(chord + s, 2), 1, 0.1, edit.beat * 2, open);
    if (b < lead - 1) osc(at, "sine", 120, 46, 0.08, 0.55, 0.22);
    const roll = b >= lead - 1 ? 8 : b >= lead - 2 ? 4 : b >= lead / 2 ? 2 : 0;
    for (let r = 0; r < roll; r++) if (b < lead - 1 || r < 6) clap(at + (r * edit.beat) / roll, 0.12 + 0.2 * ((b + r / roll) / lead));
  }
  air(start + edit.drop * 0.35, "bandpass", 400, 7000, 0.3, edit.drop * 0.6, edit.drop * 0.65 - 0.06);

  // The drop, and everything after it.
  osc(drop, "sine", 110, 32, 0.7, 1.1, 1.1);
  air(drop, "highpass", 900, 4000, 0.55, 0.004, 1.1);
  const steps = Math.round((end - drop) / step) - 4;
  for (let i = 0; i < steps; i++) {
    const at = drop + i * step;
    const inBar = i % 16;
    const chord = tune.chords[Math.floor(i / 16) % tune.chords.length];
    if (tune.kick.includes(inBar)) {
      kick(at);
      osc(at, tune.bass, note(chord, 1), note(chord, 1), 1, 0.34, step * 1.8, 620);
    } else if (inBar % 2 === 0) osc(at, tune.bass, note(chord, 1), note(chord, 1), 1, 0.26, step * 1.3, 480);
    if (tune.clap.includes(inBar)) clap(at);
    if (i % tune.hats === 0) air(at, "highpass", 8000, 9000, i % 4 === 2 ? 0.16 : 0.08, 0.001, 0.05);
    if (tune.lead.includes(inBar)) {
      const pick = [0, 7, 12, third + 12, 7][tune.lead.indexOf(inBar) % 5];
      for (const o of [0, 0.06]) osc(at, tune.wave, note(chord + pick + o, 3), note(chord + pick + o, 3), 1, 0.08, step * 2.2, 3200);
    }
  }
  // The ball hits the net on a beat, so give it a crash. Then one last chord.
  air(start + edit.land, "highpass", 2500, 6000, 0.4, 0.002, 1.3);
  for (const s of [0, third, 7, 12]) osc(end - edit.beat, "sawtooth", note(s, 2), note(s, 2), 1, 0.12, 1.4, 1800);

  let done = false;
  const stop = () => {
    if (done) return;
    done = true;
    bus.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
    setTimeout(() => {
      for (const s of stops) {
        try {
          s.stop();
        } catch {
          // It had already finished.
        }
      }
      bus.disconnect();
    }, 700);
  };
  return stop;
}
