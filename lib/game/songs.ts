import { type BuiltInSong, SONGS } from "@/config/songs";
import { songTrack } from "./drop";
import type { Edit, Track } from "./edit";
import { audio } from "./sound";

type Ready = { song: BuiltInSong; buffer: AudioBuffer };
let ready: Ready[] = [];
let asked = false;

/** Fetches the songs in the background. A replay that comes too early, or a song that fails to load, uses a beat made in code. */
export function loadSongs(songs: BuiltInSong[] = SONGS) {
  if (asked) return;
  asked = true;
  for (const song of songs.filter((s) => s.licence))
    void bytes(song.file)
      .then((data) => new OfflineAudioContext(2, 1, 44100).decodeAudioData(data))
      .then((buffer) => {
        ready = [...ready, { song, buffer }];
      })
      .catch(() => {
        // The built-in beats still play.
      });
}

/** The preview keeps its songs inside the page, where fetching may not be allowed. */
async function bytes(file: string): Promise<ArrayBuffer> {
  if (file.startsWith("data:")) return Uint8Array.from(atob(file.slice(file.indexOf(",") + 1)), (c) => c.charCodeAt(0)).buffer;
  const answer = await fetch(file);
  if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
  return answer.arrayBuffer();
}

/** The song for this replay, taking turns. Nothing until one has loaded. */
export function songFor(n: number): (Track & { play: (edit: Edit) => () => void }) | undefined {
  const next = ready[n % ready.length];
  return next && { ...songTrack(next.song.id, next.song.bpm), play: (edit) => play(next, edit) };
}

/** Starts the song so that its drop comes on `edit.drop`. Returns a function that fades it out. */
function play({ song, buffer }: Ready, { drop: lead, length }: Edit): () => void {
  const a = audio();
  if (!a) return () => {};
  const { ctx } = a;
  const source = new AudioBufferSourceNode(ctx, { buffer });
  const gain = ctx.createGain();
  source.connect(gain).connect(a.out);
  const now = ctx.currentTime + 0.02;
  // A drop very early in a file has less in front of it, so the song joins a little later.
  const wait = Math.max(lead - song.drop, 0);
  gain.gain.setValueAtTime(0, now + wait);
  gain.gain.linearRampToValueAtTime(0.8, now + wait + 0.15);
  gain.gain.setValueAtTime(0.8, now + length - 0.5);
  gain.gain.linearRampToValueAtTime(0, now + length + 0.4);
  source.start(now + wait, Math.max(song.drop - lead, 0));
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
