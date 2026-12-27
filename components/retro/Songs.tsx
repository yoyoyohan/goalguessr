"use client";

import { useEffect, useRef, useState } from "react";
import { addSong, loadSongs, moveDrop, playSong, removeSong, type Song } from "@/lib/game/songs";
import { wake } from "@/lib/game/sound";

const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;

/** For trying songs under the highlight replays before they are licensed. Players on the live site never see it. */
export function Songs() {
  const [songs, setSongs] = useState<Song[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const hush = useRef(() => {});
  useEffect(() => {
    void loadSongs().then(setSongs);
    return () => hush.current();
  }, []);

  const hear = (id: string) => {
    wake();
    hush.current();
    hush.current = playSong(id, { drop: 3, length: 8 });
  };
  const add = async (files: File[]) => {
    setBusy(true);
    setProblem("");
    const failed: string[] = [];
    for (const file of files) {
      try {
        setSongs(await addSong(file));
      } catch {
        failed.push(file.name);
      }
    }
    if (failed.length) setProblem(`Couldn't open ${failed.join(", ")}. Try an MP3 or WAV file.`);
    setBusy(false);
  };
  const nudge = async (song: Song, by: number) => {
    setSongs(await moveDrop(song.id, song.drop + by));
    hear(song.id);
  };

  return (
    <section className="songs">
      <h2>Replay songs</h2>
      <p className="lead">Try your own songs under the highlight replays. The shot lands on the drop. Files stay on this device and are never uploaded.</p>
      <label className="ghost">
        {busy ? "Finding the drop…" : "Add songs"}
        <input
          type="file"
          accept="audio/*"
          multiple
          disabled={busy}
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            void add(files);
          }}
        />
      </label>
      {problem && <p role="alert">{problem}</p>}
      <ul>
        {songs.map((s) => (
          <li key={s.id}>
            <b>{s.name}</b>
            <span>
              Drop at {clock(s.drop)}, {Math.round(s.bpm)} beats a minute
            </span>
            <span className="tools">
              <button onClick={() => hear(s.id)}>Hear the drop</button>
              {[-5, -0.1, 0.1, 5].map((by) => (
                <button key={by} onClick={() => void nudge(s, by)} aria-label={`Move the drop ${Math.abs(by)} seconds ${by < 0 ? "earlier" : "later"}`}>
                  {by > 0 ? "+" : "−"}
                  {Math.abs(by)}s
                </button>
              ))}
              <button
                onClick={() => {
                  hush.current();
                  void removeSong(s.id).then(setSongs);
                }}
              >
                Remove
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
