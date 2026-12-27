// Finds the drop in a song, cuts out the part the replay needs and prints the entry for config/songs.ts.
// Usage: npm run add:song -- "path/to/song.mp3" [drop in seconds]
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { basename, extname } from "node:path";
import { findDrop } from "../lib/game/drop";

const [path, given] = process.argv.slice(2);
if (!path) {
  console.error('Give a song file: npm run add:song -- "path/to/song.mp3"');
  process.exit(1);
}
const RATE = 22050;
const raw = execFileSync("ffmpeg", ["-v", "error", "-i", path, "-ac", "1", "-ar", String(RATE), "-f", "f32le", "-"], { maxBuffer: 2 ** 30 });
const samples = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length - (raw.length % 4)));
const found = findDrop(samples, RATE);
const drop = given ? Number(given) : found.drop;
const from = Math.max(drop - 6, 0);
const id = basename(path, extname(path)).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
mkdirSync("public/music", { recursive: true });
execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", String(from), "-i", path, "-t", "18", "-map", "0:a", "-map_metadata", "-1", "-c:a", "libmp3lame", "-b:a", "128k", `public/music/${id}.mp3`]);
console.log(`Drop at ${drop.toFixed(2)} s, ${found.bpm} beats a minute. Saved public/music/${id}.mp3. Add this to config/songs.ts:\n`);
console.log(`  { id: "${id}", title: "", artist: "", file: "/music/${id}.mp3", bpm: ${found.bpm}, drop: ${(drop - from).toFixed(3)}, licence: "" },`);
