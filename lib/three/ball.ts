import * as THREE from "three";
import type { Build } from "../game/career";

export type BallLook = { base: string; patch: string; accent?: string; build?: Build };
type V = [number, number, number];

/** How a ball is put together: flat faces of a solid, blown up into a sphere. `kind` tells panels of different shape apart. */
type Panel = { n: V; h: number; kind: number };

const unit = ([x, y, z]: V): V => {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
};
const g = (1 + Math.sqrt(5)) / 2;
const ICOSA = [-1, 1].flatMap((a) => [-g, g].flatMap((b): V[] => [[0, a, b], [a, b, 0], [b, 0, a]])).map(unit);
const DODECA = [
  ...[-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [-1, 1].map((c): V => [a, b, c]))),
  ...[-1, 1].flatMap((a) => [-1, 1].flatMap((b): V[] => [[0, b * g, a / g], [b * g, a / g, 0], [a / g, 0, b * g]])),
].map(unit);
const CUBE: V[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const TETRA: V[] = ([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]] as V[]).map(unit);
const flip = ([x, y, z]: V): V => [-x, -y, -z];
const faces = (list: V[], h: number, kind: number): Panel[] => list.map((n) => ({ n, h, kind }));

const PANELS: Record<Build, Panel[]> = {
  /** Twelve pentagons and twenty hexagons, stitched. */
  thirtytwo: [...faces(ICOSA, 2.32744, 1), ...faces(DODECA, 2.26728, 0)],
  /** Six groups of three strips, as leather balls were before the war. */
  strips: faces(CUBE, 1, 0),
  /** Twelve five-sided panels. */
  twelve: faces(ICOSA, 1, 0),
  /** Eight moulded panels: four broad, four three-cornered. */
  eight: [...faces(TETRA, 1, 0), ...faces(TETRA.map(flip), 1.13, 1)],
  /** Six panels with swept, hooked edges. */
  six: faces(CUBE, 1, 0),
};

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

/** At a point on the ball: which panel, how far to its nearest seam, and the artwork (0 base, 1 patch, 2 accent). */
export function surface(build: Build, x: number, y: number, z: number): { panel: number; seam: number; art: number; height: number } {
  let [px, py, pz] = [x, y, z];
  if (build === "six") {
    // A twist that has the same symmetry as a cube, so all six panels stay alike.
    const k = 1.5;
    px = x + k * y * z * (y * y - z * z);
    py = y + k * z * x * (z * z - x * x);
    pz = z + k * x * y * (x * x - y * y);
    const l = Math.hypot(px, py, pz);
    [px, py, pz] = [px / l, py / l, pz / l];
  }
  const panels = PANELS[build];
  let [best, second, panel] = [-9, -9, 0];
  for (let i = 0; i < panels.length; i++) {
    const { n, h } = panels[i];
    const d = (px * n[0] + py * n[1] + pz * n[2]) / h;
    if (d > best) [second, best, panel] = [best, d, i];
    else if (d > second) second = d;
  }
  let seam = (best - second) * panels[panel].h * 0.75;
  const kind = panels[panel].kind;
  if (build === "strips") {
    const axis = panel >> 1;
    const along = [py / Math.abs(px), pz / Math.abs(py), px / Math.abs(pz)][axis];
    const a = Math.atan(along) / (Math.PI / 4);
    seam = Math.min(seam, Math.abs(Math.abs(a) - 1 / 3) * 0.55);
    panel = panel * 3 + (a < -1 / 3 ? 0 : a > 1 / 3 ? 2 : 1);
  }

  let art = 0;
  if (build === "thirtytwo") art = kind;
  if (build === "strips") art = panel % 3 === 1 ? 1 : 0;
  if (build === "twelve") {
    // A five-pointed flash in the middle of every panel.
    art = seam > 0.27 ? 1 : seam > 0.2 && seam < 0.225 ? 2 : 0;
  }
  if (build === "eight") {
    // Rings that cross the broad panels, and a blade in each small one.
    const ring = 1 - best * panels[panel].h;
    art = kind === 1 ? (seam > 0.09 ? 1 : 0) : ring < 0.05 ? 2 : ring > 0.085 && ring < 0.12 ? 1 : 0;
  }
  if (build === "six") {
    // Ribbons that follow the hooked seams, a different colour on each side.
    const axis = panel >> 1;
    art = seam > 0.05 && seam < 0.16 ? (axis === 1 ? 2 : 1) : seam > 0.2 && seam < 0.225 ? 1 : 0;
  }

  const stitched = build === "thirtytwo" || build === "strips";
  let height = smooth(0, stitched ? 0.05 : 0.022, seam);
  if (!stitched && seam > 0.03) {
    // Moulded grip: fine grooves on the newer balls.
    const groove = build === "eight" ? Math.sin((best * panels[panel].h) * 150) : Math.sin(x * 95) * Math.sin(y * 95) * Math.sin(z * 95) * 1.6;
    height -= 0.1 * smooth(0.2, 1, groove);
  }
  return { panel, seam, art, height };
}

const cache = new Map<string, { colour: HTMLCanvasElement; bump?: HTMLCanvasElement }>();

function paint(look: BallLook, w: number, relief: boolean) {
  const { base, patch, accent = patch, build = "thirtytwo" } = look;
  const key = [base, patch, accent, build, w].join();
  const old = cache.get(key);
  if (old) return old;
  const h = w / 2;
  const rgb = [base, patch, accent].map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
  const canvas = () => Object.assign(document.createElement("canvas"), { width: w, height: h });
  const colour = canvas();
  const bump = relief ? canvas() : undefined;
  const ink = colour.getContext("2d")!;
  const image = ink.createImageData(w, h);
  const heights = ink.createImageData(w, h);
  const at = (x: number, y: number) => {
    const [phi, theta] = [(x / w) * Math.PI * 2, (y / h) * Math.PI];
    const st = Math.sin(theta);
    return surface(build, -Math.cos(phi) * st, Math.cos(theta), Math.sin(phi) * st);
  };
  const all = Array.from({ length: w * h }, (_, i) => at((i % w) + 0.5, Math.floor(i / w) + 0.5));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = all[y * w + x];
      let c = rgb[s.art];
      // Where two colours meet, look closer, so the edge is smooth.
      if ([x ? -1 : 0, x < w - 1 ? 1 : 0, y ? -w : 0, y < h - 1 ? w : 0].some((d) => all[y * w + x + d].art !== s.art)) {
        c = [0, 0, 0];
        for (let k = 0; k < 16; k++) rgb[at(x + ((k % 4) + 0.5) / 4, y + ((k >> 2) + 0.5) / 4).art].forEach((v, j) => (c[j] += v / 16));
      }
      const shade = 0.42 + 0.58 * smooth(0.002, relief ? 0.02 : 0.035, s.seam);
      const i = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) {
        image.data[i + k] = c[k] * shade;
        heights.data[i + k] = 255 * Math.min(Math.max(s.height, 0), 1);
      }
      image.data[i + 3] = heights.data[i + 3] = 255;
    }
  }
  ink.putImageData(image, 0, 0);
  bump?.getContext("2d")!.putImageData(heights, 0, 0);
  const made = { colour, bump };
  if (cache.size > 24) cache.clear();
  cache.set(key, made);
  return made;
}

/** The ball's artwork and seams. `fine` adds raised panels and grip, for close looks. */
export function ballMaps(look: BallLook = { base: "#ffffff", patch: "#1d2230" }, fine = false) {
  const { colour, bump } = paint(look, fine ? 1024 : 512, fine);
  const map = new THREE.CanvasTexture(colour);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return { map, bumpMap: bump ? new THREE.CanvasTexture(bump) : null };
}
