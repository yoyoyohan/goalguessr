import { findDrop, songTrack } from "./drop";
import type { Edit, Track } from "./edit";
import { audio } from "./sound";

/** A song file from the player's own computer. `drop` is in seconds from the start of the file. */
export type Song = { id: string; name: string; file: Blob; drop: number; bpm: number };
/** The few seconds around the drop, ready to play. Keeping whole songs open would fill a phone's memory. */
type Clip = { buffer: AudioBuffer; drop: number };
export type SongTrack = Track & { clip: Clip };

const [BEFORE, AFTER] = [8, 13];
let songs: Song[] = [];
const clips = new Map<string, Clip>();

const open = () =>
  new Promise<IDBObjectStore>((done, fail) => {
    const ask = indexedDB.open("goal-game-songs", 1);
    ask.onupgradeneeded = () => ask.result.createObjectStore("songs", { keyPath: "id" });
    ask.onsuccess = () => done(ask.result.transaction("songs", "readwrite").objectStore("songs"));
    ask.onerror = () => fail(ask.error);
  });

/** Songs are kept in this browser and never sent anywhere. If storage is blocked they last until the page closes. */
async function keep(change: (store: IDBObjectStore) => void) {
  try {
    change(await open());
  } catch {
    // The copy in memory still works.
  }
}

const decode = async (file: Blob) => new OfflineAudioContext(2, 1, 44100).decodeAudioData(await file.arrayBuffer());

function cut(song: Song, whole: AudioBuffer) {
  const from = Math.max(Math.floor((song.drop - BEFORE) * whole.sampleRate), 0);
  const to = Math.min(Math.ceil((song.drop + AFTER) * whole.sampleRate), whole.length);
  const buffer = new AudioBuffer({ length: Math.max(to - from, 1), numberOfChannels: whole.numberOfChannels, sampleRate: whole.sampleRate });
  for (let c = 0; c < whole.numberOfChannels; c++) buffer.copyToChannel(whole.getChannelData(c).subarray(from, to), c);
  clips.set(song.id, { buffer, drop: song.drop - from / whole.sampleRate });
}

export async function loadSongs(): Promise<Song[]> {
  if (songs.length) return songs;
  try {
    const store = await open();
    const saved = await new Promise<Song[]>((done, fail) => {
      const ask = store.getAll();
      ask.onsuccess = () => done(ask.result);
      ask.onerror = () => fail(ask.error);
    });
    for (const song of saved) cut(song, await decode(song.file));
    if (!songs.length) songs = saved;
  } catch {
    // Storage is blocked or a file no longer opens. The built-in beats still play.
  }
  return songs;
}

/** Opens a song file and finds its drop. Throws if the browser cannot read it. */
export async function addSong(file: File): Promise<Song[]> {
  const whole = await decode(file);
  const mono = whole.getChannelData(0).slice();
  if (whole.numberOfChannels > 1) whole.getChannelData(1).forEach((v, i) => (mono[i] = (mono[i] + v) / 2));
  const song: Song = { id: file.name, name: file.name.replace(/\.[^.]+$/, ""), file, ...findDrop(mono, whole.sampleRate) };
  cut(song, whole);
  songs = [...songs.filter((s) => s.id !== song.id), song];
  await keep((store) => store.put(song));
  return songs;
}

export async function moveDrop(id: string, drop: number): Promise<Song[]> {
  const old = songs.find((s) => s.id === id);
  if (!old) return songs;
  const whole = await decode(old.file);
  const song = { ...old, drop: Math.min(Math.max(drop, 0), Math.max(whole.duration - 1, 0)) };
  cut(song, whole);
  songs = songs.map((s) => (s.id === id ? song : s));
  await keep((store) => store.put(song));
  return songs;
}

export async function removeSong(id: string): Promise<Song[]> {
  songs = songs.filter((s) => s.id !== id);
  clips.delete(id);
  await keep((store) => store.delete(id));
  return songs;
}

/** The song for this replay, taking turns. Nothing if the player has not added any. */
export function songFor(n: number): SongTrack | undefined {
  const ready = songs.filter((s) => clips.has(s.id));
  const song = ready[n % ready.length];
  return song && { ...songTrack(song.id, song.bpm), clip: clips.get(song.id)! };
}

/** Plays a song so that its drop comes `lead` seconds from now, for `length` seconds. Returns a function that fades it out. */
export function playSong(id: string, { drop: lead, length }: Pick<Edit, "drop" | "length">): () => void {
  const a = audio();
  const clip = clips.get(id);
  if (!a || !clip) return () => {};
  const { ctx } = a;
  const source = new AudioBufferSourceNode(ctx, { buffer: clip.buffer });
  const gain = ctx.createGain();
  source.connect(gain).connect(a.out);
  const now = ctx.currentTime + 0.02;
  // A drop very early in a file has less in front of it, so the song joins a little later.
  const wait = Math.max(lead - clip.drop, 0);
  gain.gain.setValueAtTime(0, now + wait);
  gain.gain.linearRampToValueAtTime(0.8, now + wait + 0.15);
  gain.gain.setValueAtTime(0.8, now + length - 0.5);
  gain.gain.linearRampToValueAtTime(0, now + length + 0.4);
  source.start(now + wait, Math.max(clip.drop - lead, 0));
  source.stop(now + length + 0.5);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
    source.stop(ctx.currentTime + 0.7);
  };
}
