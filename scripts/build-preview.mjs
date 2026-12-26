// Packs the movement test, the retro design preview and the goal editor into one HTML file each.
import { build } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";

const PAGES = [
  {
    entry: "scripts/preview-entry.tsx",
    out: "preview/index.html",
    title: "Goal sketch movement test",
    about: "A phone-first test page that plays 3D and top-down animated sketches of famous soccer goals and their celebrations. Pick a goal, play, pause, scrub, slow it down, and read what still needs checking against footage.",
  },
  {
    entry: "scripts/retro-entry.tsx",
    out: "preview/retro.html",
    title: "Retro matchday preview",
    about: "A playable preview of a daily guess-the-goal soccer game with a seventies matchday look: pitch green, curving stripes, a leather ball, flip scoreboard, clue cards that turn over and a ticket stub for the result. Watch an animated 3D goal, type who scored it, and collect points.",
  },
  {
    entry: "scripts/editor-entry.tsx",
    out: "preview/editor.html",
    title: "Goal editor",
    about: "A laptop tool for correcting animated sketches of soccer goals. Drag players and the ball on a pitch seen from above, move points on a timeline, load a video file to compare, see the goal in 3D and read live movement checks. Similar to a keyframe animation editor.",
  },
];

mkdirSync("preview", { recursive: true });
await Promise.all(PAGES.map(pack));

async function pack({ entry, out, title, about }) {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    minify: true,
    write: false,
    outdir: "preview",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    loader: { ".woff2": "dataurl", ".woff": "empty" },
  });
  const js = result.outputFiles.find((f) => f.path.endsWith(".js")).text.replaceAll("</script", "<\\/script");
  const css = result.outputFiles.find((f) => f.path.endsWith(".css")).text;
  writeFileSync(
    out,
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<meta name="claude:search" content="${about}">
<meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content"><style>${css}</style></head>
<body><div id="root"></div><script>${js}</script></body></html>`,
  );
  console.log(`Wrote ${out}`);
}
