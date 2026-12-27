const GLYPHS = {
  sun: "M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9ZM12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.8 1.8M17.2 17.2 19 19M19 5l-1.8 1.8M6.8 17.2 5 19",
  moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z",
  sound: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5ZM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11",
  mute: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5ZM16 9.5l5 5M21 9.5l-5 5",
  help: "M8.4 9a3.7 3.7 0 1 1 5.4 3.3c-1.2.7-1.8 1.3-1.8 2.7M12 18.6v.1",
  back: "M15 5l-7 7 7 7",
  lock: "M6.5 11h11v8.5h-11zM8.8 11V8a3.2 3.2 0 0 1 6.4 0v3",
  play: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 5 3.8 2.8-1.5 4.4H9.7l-1.5-4.4L12 8Zm0-5v5m8.6 1.2-4.8 1.6m1.5 8.5-3-4.1m-7.6 4.1 3-4.1M3.4 9.2l4.8 1.6",
  album: "M5 3h11l3 3v15H5zM9 8h6v6H9zM9 18h6",
  locker: "M5 3h14v18H5zM12 3v18M9 7H7.5M9 9.5H7.5M16.5 7H15M16.5 9.5H15M9.7 13v2.5M14.3 13v2.5",
  undo: "M8 5L4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11H8",
  bin: "M4.5 6.5h15M9.5 6V3.5h5V6M6.5 6.5l1 14h9l1-14M10.3 10.5v6M13.7 10.5v6",
  stats: "M4 21V11h4v10M10 21V4h4v17M16 21v-7h4v7M2 21h20",
};
export type Glyph = keyof typeof GLYPHS;

export function Icon({ name }: { name: Glyph }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={GLYPHS[name]} />
    </svg>
  );
}
