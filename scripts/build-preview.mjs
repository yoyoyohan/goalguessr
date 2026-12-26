// Packs the movement test into one HTML file that opens on any phone.
import { build } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";

const result = await build({
  entryPoints: ["scripts/preview-entry.tsx"],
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

mkdirSync("preview", { recursive: true });
writeFileSync(
  "preview/index.html",
  `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Goal sketch movement test</title>
<meta name="claude:search" content="A phone-first test page that plays 3D and top-down animated sketches of famous soccer goals and their celebrations. Pick a goal, play, pause, scrub, slow it down, and read what still needs checking against footage.">
<meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head>
<body><div id="root"></div><script>${js}</script></body></html>`,
);
console.log("Wrote preview/index.html");
