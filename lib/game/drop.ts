import type { Track } from "./edit";

/** Steps a second when measuring loudness. */
const RATE = 200;
/** Every tempo counts as a number in this range. Half or double the speed has the same beats. */
const SLOWEST = 114;

/** Loudness of the bass and of everything, `RATE` times a second. */
function levels(samples: Float32Array, rate: number) {
  const hop = rate / RATE;
  const n = Math.floor(samples.length / hop);
  const bass = new Float32Array(n);
  const full = new Float32Array(n);
  const k = 1 - Math.exp((-2 * Math.PI * 140) / rate);
  let [a, b] = [0, 0];
  for (let i = 0; i < n; i++) {
    const [from, to] = [Math.floor(i * hop), Math.floor((i + 1) * hop)];
    let [low, all] = [0, 0];
    for (let j = from; j < to; j++) {
      a += k * (samples[j] - a);
      b += k * (a - b);
      low += b * b;
      all += samples[j] * samples[j];
    }
    bass[i] = Math.sqrt(low / (to - from));
    full[i] = Math.sqrt(all / (to - from));
  }
  return { bass, full };
}

/** How sharply the sound gets louder at each step. Drum hits stand out. */
const hits = (level: Float32Array) => level.map((v, i) => Math.max(v - (level[i - 2] ?? v), 0));

/**
 * Finds the first big drop in a song, in seconds, and the speed of the beat after it.
 * A drop is where the bass comes back in hard and stays. It is a good guess, not a certainty, so the player can move it.
 */
export function findDrop(samples: Float32Array, rate: number): { drop: number; bpm: number } {
  const { bass, full } = levels(samples, rate);
  const n = bass.length;
  const sums = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) sums[i + 1] = sums[i] + bass[i];
  const mean = (from: number, to: number) => {
    const [a, b] = [Math.max(from, 0), Math.min(to, n)];
    return b > a ? (sums[b] - sums[a]) / (b - a) : 0;
  };
  // Long enough after to rule out one loud hit, and short enough before to catch the gap many songs leave.
  const jump = (i: number) => mean(i, i + 6 * RATE) - mean(i - 2 * RATE, i);
  const [first, last] = [Math.min(4 * RATE, n >> 2), Math.max(n - 8 * RATE, (n >> 2) + 1)];
  let most = 0;
  for (let i = first; i < last; i += 4) most = Math.max(most, jump(i));
  let at = first;
  while (at < last && jump(at) < most * 0.8) at += 4;
  // Climb to the top of that rise, then settle on its hardest hit.
  let top = at;
  for (let i = at; i < Math.min(at + 3 * RATE, last); i++) if (jump(i) > jump(top)) top = i;
  const bassHits = hits(bass);
  const allHits = hits(full);
  let best = top;
  const strength = (i: number) => (bassHits[i] ?? 0) * 2 + (allHits[i] ?? 0);
  for (let i = Math.max(top - RATE * 0.25, 0); i < top + RATE * 0.25; i++) if (strength(i) > strength(best)) best = i;
  return { drop: Math.max(best - 1, 0) / RATE, bpm: tempo(allHits.subarray(best, best + 16 * RATE)) };
}

/** The speed whose beats, one to eight apart, line up best with each other. */
function tempo(strength: Float32Array): number {
  const n = strength.length;
  const average = strength.reduce((s, v) => s + v, 0) / (n || 1);
  const match: number[] = [];
  const longest = Math.ceil((8 * 60 * RATE) / SLOWEST) + 2;
  for (let lag = 0; lag <= longest; lag++) {
    let sum = 0;
    for (let i = 0; i + lag < n; i++) sum += (strength[i] - average) * (strength[i + lag] - average);
    match.push(n > lag ? sum / (n - lag) : 0);
  }
  let [best, most] = [128, -Infinity];
  for (let bpm = SLOWEST; bpm < SLOWEST * 2; bpm += 0.25) {
    let score = 0;
    for (let beats = 1; beats <= 8; beats++) {
      const lag = (beats * 60 * RATE) / bpm;
      const i = Math.floor(lag);
      score += match[i] + (match[i + 1] - match[i]) * (lag - i);
    }
    if (score > most) [best, most] = [bpm, score];
  }
  return best;
}

/** Faster songs get more beats of build-up, so it always lasts about four seconds. */
export const songTrack = (id: string, bpm: number): Track => ({ id, bpm, dropBeat: bpm < 150 ? 8 : bpm < 190 ? 12 : 16 });
