// Packs the movement test, the retro design preview and the goal editor into one HTML file each.
import { build } from "esbuild";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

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
    about: "A playable preview of a daily guess-the-goal soccer game with a seventies matchday look and a 3D stadium. Watch an animated goal, name the scorer, and get a slow-motion highlight replay cut to music. Also has a timed mode, a one-miss mode, training by theme, past matchdays, friend challenges, ranks with unlockable balls, a sticker album, trophies and stats.",
  },
  {
    entry: "scripts/editor-entry.tsx",
    out: "preview/editor.html",
    title: "Goal editor",
    about: "A laptop tool for correcting animated sketches of soccer goals. Drag players and the ball on a pitch seen from above, move points on a timeline, load a video file to compare, see the goal in 3D and read live movement checks. Similar to a keyframe animation editor.",
  },
];

/** Lets a page import every goal file at once, so a new goal shows up without being listed anywhere. */
const allGoals = {
  name: "all-goals",
  setup(b) {
    b.onResolve({ filter: /^goals:all$/ }, () => ({ path: "all", namespace: "goals" }));
    b.onLoad({ filter: /.*/, namespace: "goals" }, () => {
      const files = readdirSync("goals").filter((f) => f.endsWith(".json")).sort();
      return {
        contents: `${files.map((f, i) => `import g${i} from "./goals/${f}";`).join("\n")}\nexport default [${files.map((_, i) => `g${i}`).join(",")}];`,
        resolveDir: process.cwd(),
      };
    });
  },
};

/** Puts the songs inside the page, because a single file has no folder to fetch them from. */
const songsInside = {
  name: "songs-inside",
  setup(b) {
    b.onLoad({ filter: /config\/songs\.ts$/ }, ({ path }) => ({
      contents: readFileSync(path, "utf8").replace(/"\/(music\/[^"]+)"/g, (_, file) => `"data:audio/mpeg;base64,${readFileSync(`public/${file}`).toString("base64")}"`),
      loader: "ts",
    }));
  },
};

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
    plugins: [allGoals, songsInside],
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
