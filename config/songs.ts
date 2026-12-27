/**
 * A song that ships with the game. `bpm` and `drop` (in seconds) come from `npm run add:song`.
 * `licence` says who allowed it to be used in this game. A song without one is never played.
 */
export type BuiltInSong = { id: string; title: string; artist: string; file: string; bpm: number; drop: number; licence: string };

/** Empty until the first song is licensed. The beats made in code play until then. See MUSIC.md. */
export const SONGS: BuiltInSong[] = [];
