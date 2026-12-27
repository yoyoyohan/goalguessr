/** Every sound is made in code, so there is nothing to license. Nothing plays until the player taps. */
const KEY = "goal-game-muted";
let ctx: AudioContext | undefined;
let out: GainNode;
let hiss: AudioBuffer;
let murmur: GainNode | undefined;
let muted: boolean | undefined;

export function isMuted() {
  if (muted === undefined) {
    try {
      muted = localStorage.getItem(KEY) === "1";
    } catch {
      muted = false;
    }
  }
  return muted;
}

export function setMuted(value: boolean) {
  muted = value;
  try {
    localStorage.setItem(KEY, value ? "1" : "0");
  } catch {
    // Storage is blocked. It is remembered until the page closes.
  }
  if (ctx) out.gain.setTargetAtTime(value ? 0 : 1, ctx.currentTime, 0.05);
}

/** Call from a tap. Phones block sound that starts by itself. */
export function wake() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createGain();
      out.gain.value = isMuted() ? 0 : 1;
      out.connect(ctx.destination);
      hiss = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const data = hiss.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    void ctx.resume();
  } catch {
    // No sound on this device. The game does not need it.
  }
}

/** For the music. Nothing until the first tap. */
export const audio = () => (ctx && ctx.state !== "closed" ? { ctx, out, hiss } : undefined);

type Shape = [seconds: number, level: number][];

function noise(low: number, high: number, shape: Shape, loop = false) {
  if (!ctx) return;
  const source = ctx.createBufferSource();
  source.buffer = hiss;
  source.loop = true;
  const top = new BiquadFilterNode(ctx, { type: "lowpass", frequency: high });
  const bottom = new BiquadFilterNode(ctx, { type: "highpass", frequency: low });
  const gain = ctx.createGain();
  source.connect(top).connect(bottom).connect(gain).connect(out);
  envelope(gain.gain, shape);
  source.start(ctx.currentTime, Math.random() * 2);
  if (!loop) source.stop(ctx.currentTime + shape[shape.length - 1][0]);
  return gain;
}

function tone(from: number, to: number, type: OscillatorType, shape: Shape, wobble = 0) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const end = ctx.currentTime + shape[shape.length - 1][0];
  osc.type = type;
  osc.frequency.setValueAtTime(from, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(to, end);
  if (wobble) {
    const pea = ctx.createOscillator();
    const depth = ctx.createGain();
    pea.frequency.value = 34;
    depth.gain.value = wobble;
    pea.connect(depth).connect(osc.frequency);
    pea.start();
    pea.stop(end);
  }
  osc.connect(gain).connect(out);
  envelope(gain.gain, shape);
  osc.start();
  osc.stop(end);
}

function envelope(param: AudioParam, shape: Shape) {
  const now = ctx!.currentTime;
  param.setValueAtTime(0, now);
  for (const [at, level] of shape) param.linearRampToValueAtTime(level, now + at);
}

export const sound = {
  /** The hum of a full ground, for as long as a match is on. */
  crowd(on: boolean) {
    if (!ctx) return;
    if (on && !murmur) murmur = noise(180, 750, [[1.5, 0.05]], true);
    if (murmur) murmur.gain.setTargetAtTime(on ? 0.05 : 0, ctx.currentTime, 0.4);
  },
  whistle() {
    tone(2350, 2300, "square", [[0.02, 0.05], [0.42, 0.05], [0.5, 0]], 130);
  },
  kick() {
    tone(150, 45, "sine", [[0.005, 0.5], [0.16, 0]]);
    noise(900, 4000, [[0.004, 0.12], [0.04, 0]]);
  },
  goal(first: boolean) {
    const long = first ? 4.2 : 2.8;
    noise(260, 1500, [[0.25, 0.42], [long * 0.45, 0.3], [long, 0]]);
    noise(700, 2600, [[0.4, 0.16], [long, 0]]);
    [392, 494, 587, ...(first ? [784] : [])].forEach((f, i) => setTimeout(() => tone(f, f, "triangle", [[0.02, 0.2], [0.14, 0.14], [0.5, 0]]), 90 * i));
  },
  /** The groan when a shot goes wide. */
  miss() {
    noise(160, 620, [[0.12, 0.26], [0.35, 0.18], [0.9, 0]]);
    tone(220, 130, "sawtooth", [[0.05, 0.03], [0.5, 0]]);
  },
  right() {
    [659, 988].forEach((f, i) => setTimeout(() => tone(f, f, "triangle", [[0.01, 0.22], [0.1, 0.12], [0.3, 0]]), 80 * i));
  },
  tick() {
    tone(1200, 1100, "square", [[0.003, 0.05], [0.05, 0]]);
  },
  card() {
    noise(1800, 6000, [[0.01, 0.09], [0.08, 0]]);
  },
};
