import * as THREE from "three";
import { RATE, type CompiledGoal } from "../engine/compile";
import { PITCH } from "../engine/pitch";
import { finisher } from "../game/edit";
import { pitchStrokes, type Pt } from "../engine/pitch-lines";
import { drawName, INK, type Box } from "../engine/render";
import { createFraming, followAngle, type Angle } from "./framing";
import { createStadium, type Look } from "./stadium";
import { createFigure, FIGURE_SCALE, type Joints, type V3 } from "./figure";

export type { Angle, Look };

export const ANGLES = {
  side: { turn: -1.45, tilt: 0.42 },
  above: { turn: 0, tilt: 1.5 },
  behind: { turn: Math.PI, tilt: 0.34 },
} satisfies Record<string, Angle>;

const SKIN = "#e9c99b";
const KEEPER = "#e0a21b";
const BASE_LAYER = "#8d9cc4";
const BALL_RADIUS = 0.19;
const LENS = 30;

export type Scene3D = ReturnType<typeof createScene>;

/** Where to stand and what to look at, in metres: [across, up, along]. */
export type Shot = { eye: V3; look: V3; lens: number };
/** The ball and the line it leaves, when the player has picked their own. */
export type Kit3D = { ball: { base: string; patch: string }; trail: string };
export type DrawOptions3D = { names?: boolean; reducedMotion?: boolean; follow?: boolean; shot?: Shot; seconds?: number; /** 0 to 1. Lights up the ball's line. */ glow?: number };

/** Draws a compiled goal in 3D. It reads the same data as the flat sketch and adds nothing to it. */
export function createScene(canvas: HTMLCanvasElement, labels: HTMLCanvasElement | null, goal: CompiledGoal, look: Look = "paper", kit?: Kit3D) {
  const paper = look === "paper";
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(INK.paper);
  scene.fog = new THREE.Fog(INK.paper, 70, 150);
  const camera = new THREE.PerspectiveCamera(LENS, 1, 1, 400);

  const night = look === "night";
  scene.add(new THREE.HemisphereLight(night ? "#dbe6ff" : "#ffffff", paper ? "#d9c9a4" : "#7fa56a", night ? 1.15 : 2.1));
  const sun = new THREE.DirectionalLight(night ? "#eef3ff" : "#fff4dc", paper ? 1.9 : 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.03;
  sun.shadow.camera.far = 90;
  scene.add(sun, sun.target);

  const sharpness = renderer.capabilities.getMaxAnisotropy();
  const stadium = look === "paper" ? undefined : createStadium(scene, look, sharpness);
  scene.add(createGround(sharpness, paper));
  const net = createGoalFrame(scene, goal, paper);
  const trail = createTrail(scene, goal, kit?.trail ?? (paper ? INK.ball : "#a9e2ff"));
  const ball = createBall(scene, goal, kit?.ball);
  const figures = goal.players.map((p) => ({ player: p, pose: createFigure(goal, p) }));
  const parts = createParts(scene, figures.length);

  const scorerId = finisher(goal.goal);
  const { framing, swing, after } = createFraming(goal);
  const target = new THREE.Vector3();
  const point = new THREE.Vector3();

  function draw(width: number, height: number, dpr: number, t: number, from: Angle, options: DrawOptions3D = {}) {
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);

    camera.aspect = width / height;
    const swinging = Boolean(options.follow && !options.reducedMotion);
    const off = swinging ? swing(t) : { turn: 0, tilt: 0 };
    const angle = { turn: from.turn + off.turn, tilt: Math.max(from.tilt + off.tilt, 0.12) };
    const { x, z, span } = framing(t, from, camera.aspect, swinging);
    const distance = span / 2 / (Math.tan((LENS * Math.PI) / 360) * camera.aspect);
    target.set(x, 0.9, z);
    camera.position.set(
      target.x + distance * Math.sin(angle.turn) * Math.cos(angle.tilt),
      target.y + distance * Math.sin(angle.tilt),
      target.z + distance * Math.cos(angle.turn) * Math.cos(angle.tilt),
    );
    if (options.shot) {
      target.set(...options.shot.look);
      camera.position.set(...options.shot.eye);
    }
    camera.fov = options.shot?.lens ?? LENS;
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (stadium) {
      const buzz = 0.12 * Math.min(Math.max((t - goal.goal.strikeTime + 1.5) / 1.5, 0), 1);
      const roar = Math.min(Math.max((t - goal.goalTime) / 0.35, 0), 1);
      stadium(options.reducedMotion ? 0 : (options.seconds ?? t), options.reducedMotion ? 0 : Math.max(buzz, roar), camera.position);
    } else {
      (scene.fog as THREE.Fog).near = distance + 40;
      (scene.fog as THREE.Fog).far = distance + 130;
    }

    const reach = options.shot ? 16 : Math.min(span * 0.95, 34);
    sun.target.position.copy(target);
    sun.position.set(target.x - 14, 34, target.z + 10);
    const sc = sun.shadow.camera;
    [sc.left, sc.right, sc.top, sc.bottom] = [-reach, reach, reach, -reach];
    sc.updateProjectionMatrix();

    const heads: V3[] = [];
    parts.begin();
    const close = Boolean(options.shot && options.follow);
    const hero = close ? goal.players.find((p) => p.data.id === scorerId)?.position(t) : undefined;
    for (const { player, pose } of figures) {
      const j = pose(t);
      heads.push(j.head);
      // Nobody stands between the camera and the celebration.
      if (off.tilt < -0.02 && player.data.side === "defend" && camera.position.distanceTo(point.set(...j.pelvis)) < distance * 0.8) continue;
      if (close && hero && player.data.id !== scorerId && inTheWay(camera.position, point.set(...j.pelvis), hero)) continue;
      dress(parts, j, player.data.side, player.data.role === "keeper", player.data.key || !paper);
    }
    parts.end();
    ball(t, close);
    trail(t, 1 - 0.85 * after(t), options.reducedMotion ? 0 : (options.glow ?? 0));
    net(t, options.reducedMotion);
    renderer.render(scene, camera);

    const ctx = labels?.getContext("2d");
    if (!ctx || !labels) return;
    const [w, h] = [Math.round(width * dpr), Math.round(height * dpr)];
    if (labels.width !== w || labels.height !== h) [labels.width, labels.height] = [w, h];
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (!options.names) return;
    ctx.lineJoin = "round";
    const b = goal.ball(t);
    const taken: Box[] = [];
    figures
      .map(({ player }, i) => ({ data: player.data, head: heads[i], near: Math.hypot(heads[i][0] - b.x, heads[i][2] - b.y) }))
      .filter((f) => f.data.key && f.data.label)
      .sort((a, c) => a.near - c.near)
      .forEach((f) => {
        point.set(f.head[0], f.head[1] + 0.3, f.head[2]).project(camera);
        if (Math.abs(point.x) > 1 || Math.abs(point.y) > 1) return;
        drawName(ctx, f.data.label, ((point.x + 1) / 2) * width, ((1 - point.y) / 2) * height - 18, 0, f.data.side, width, taken);
      });
  }

  function dispose() {
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.LineSegments || o instanceof THREE.Sprite)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat()) {
        if ("map" in m && m.map instanceof THREE.Texture) m.map.dispose();
        m.dispose();
      }
    });
    if (scene.background instanceof THREE.Texture) scene.background.dispose();
    renderer.dispose();
  }

  return { draw, dispose, follow: followAngle(goal) };
}

/** Close cameras look past anyone right in front of the lens, or standing between it and the scorer. */
function inTheWay(eye: THREE.Vector3, body: THREE.Vector3, hero: { x: number; y: number }) {
  // From behind the net, everyone belongs in the picture, the keeper most of all.
  if (eye.z < 0) return false;
  const [bx, bz] = [body.x - eye.x, body.z - eye.z];
  const [hx, hz] = [hero.x - eye.x, hero.y - eye.z];
  const near = Math.hypot(bx, bz);
  const far = Math.hypot(hx, hz) || 1;
  if (near < 3.4) return true;
  const along = (bx * hx + bz * hz) / far;
  return near < 9 && along > 0 && along < far - 0.35 && Math.abs(bx * hz - bz * hx) / far < 0.9;
}

/** The pitch markings, and the squared notebook paper under them unless there is a stadium. */
function createGround(anisotropy: number, withPaper: boolean) {
  const group = new THREE.Group();
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = INK.paper;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = INK.grid;
  ctx.globalAlpha = 0.75;
  ctx.fillRect(0, 0, 128, 3);
  ctx.fillRect(0, 0, 3, 128);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(400 / 2.5, 400 / 2.5);
  map.anisotropy = anisotropy;

  // Unlit paper keeps its colour. A second, invisible sheet only catches shadows.
  const sheet = new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2);
  const paper = new THREE.Mesh(sheet, new THREE.MeshBasicMaterial({ map }));
  paper.position.set(35, 0, 50);
  const shade = new THREE.Mesh(sheet, new THREE.ShadowMaterial({ color: INK.attack, opacity: 0.24, depthWrite: false }));
  shade.position.set(35, 0.03, 50);
  shade.receiveShadow = true;
  if (withPaper) group.add(paper);
  group.add(shade);

  pitchStrokes().forEach((strokes, pass) => {
    const material = new THREE.MeshBasicMaterial({ color: withPaper ? INK.pencil : "#fbf6e6", transparent: true, opacity: pass ? 0.4 : 0.9, side: THREE.DoubleSide, depthWrite: false });
    const mesh = new THREE.Mesh(ribbons(strokes, pass ? 0.05 : withPaper ? 0.1 : 0.13), material);
    mesh.position.y = 0.012 + pass * 0.004;
    group.add(mesh);
  });
  return group;
}

function ribbons(strokes: Pt[][], width: number) {
  const position: number[] = [];
  const index: number[] = [];
  for (const points of strokes) {
    const base = position.length / 3;
    points.forEach(([x, y], i) => {
      const a = points[Math.max(i - 1, 0)];
      const b = points[Math.min(i + 1, points.length - 1)];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = (-(b[1] - a[1]) / len) * (width / 2);
      const ny = ((b[0] - a[0]) / len) * (width / 2);
      position.push(x + nx, 0, y + ny, x - nx, 0, y - ny);
      if (i) {
        const o = base + i * 2;
        index.push(o - 2, o - 1, o, o - 1, o + 1, o);
      }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  return g;
}

/** Posts, bar and a net that bulges where the ball lands. */
function createGoalFrame(scene: THREE.Scene, goal: CompiledGoal, paper: boolean) {
  const { leftPost: l, rightPost: r, barHeight: h, netDepth } = PITCH;
  const R = 0.075;
  const white = new THREE.MeshLambertMaterial({ color: "#ffffff" });
  const edge = outlineMaterial(0.03);
  const frame = new THREE.Group();
  const pole = (a: V3, b: V3, radius: number) => {
    const from = new THREE.Vector3(...a);
    const dir = new THREE.Vector3(...b).sub(from);
    const g = new THREE.CylinderGeometry(radius, radius, dir.length(), 14);
    for (const m of [white, edge]) {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.copy(from).addScaledVector(dir, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      mesh.castShadow = m === white;
      frame.add(mesh);
    }
  };
  pole([l - R, 0, 0], [l - R, h + R, 0], R);
  pole([r + R, 0, 0], [r + R, h + R, 0], R);
  pole([l - 2 * R, h + R, 0], [r + 2 * R, h + R, 0], R);
  const top = 0.9;
  for (const x of [l - R, r + R]) {
    pole([x, h, 0], [x, h, -top], 0.03);
    pole([x, h, -top], [x, 0, -netDepth], 0.03);
  }
  scene.add(frame);

  // Each panel is a grid of cords between four corners.
  type Panel = [V3, V3, V3, V3, number, number];
  const panels: Panel[] = [
    [[l, h, -top], [r, h, -top], [l, 0, -netDepth], [r, 0, -netDepth], 26, 10],
    [[l, h, 0], [r, h, 0], [l, h, -top], [r, h, -top], 26, 4],
    [[l, h, 0], [l, h, -top], [l, 0, 0], [l, 0, -netDepth], 7, 10],
    [[r, h, 0], [r, h, -top], [r, 0, 0], [r, 0, -netDepth], 7, 10],
  ];
  const rest: number[] = [];
  for (const [a, b, c, d, nu, nv] of panels) {
    const at = (i: number, j: number) => {
      const [u, v] = [i / nu, j / nv];
      for (let k = 0; k < 3; k++) rest.push((a[k] * (1 - u) + b[k] * u) * (1 - v) + (c[k] * (1 - u) + d[k] * u) * v);
    };
    for (let i = 0; i <= nu; i++) for (let j = 0; j < nv; j++) (at(i, j), at(i, j + 1));
    for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) (at(i, j), at(i + 1, j));
  }
  const geometry = new THREE.BufferGeometry();
  const attribute = new THREE.Float32BufferAttribute(rest.slice(), 3);
  geometry.setAttribute("position", attribute);
  const cords = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: paper ? INK.pencil : "#ffffff", transparent: true, opacity: paper ? 0.6 : 0.75 }));
  cords.frustumCulled = false;
  scene.add(cords);

  const hit = goal.ball(goal.goalTime + 0.12);
  const last = goal.goal.ball[goal.goal.ball.length - 1];
  const ringing = last.type === "shot" && last.hits !== undefined;
  let moved = true;

  return (t: number, still?: boolean) => {
    const since = t - goal.goalTime;
    frame.position.x = ringing && since > 0 && !still ? Math.sin(since * 80) * Math.exp(-since * 9) * 0.05 : 0;
    if (since <= 0 && !moved) return;
    moved = since > 0;
    const wave = since > 0 ? Math.min(since / 0.08, 1) * (still ? 0.35 : 0.3 + 0.8 * Math.exp(-since * 2.8) * Math.cos(since * 15)) : 0;
    const out = attribute.array;
    for (let i = 0; i < rest.length; i += 3) {
      const [x, y, z] = [rest[i], rest[i + 1], rest[i + 2]];
      const near = Math.exp(-((x - hit.x) ** 2) / 1.3 - (y - hit.z) ** 2 / 0.9) * Math.min(1, -z / 0.8);
      out[i] = x + (x - hit.x) * near * wave * -0.15;
      out[i + 1] = y + near * wave * 0.12;
      out[i + 2] = z - near * wave * 0.75;
    }
    attribute.needsUpdate = true;
  };
}

function createBall(scene: THREE.Scene, goal: CompiledGoal, colours?: Kit3D["ball"]) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 28, 20), new THREE.MeshLambertMaterial({ map: ballTexture(colours) }));
  mesh.castShadow = true;
  const edge = new THREE.Mesh(mesh.geometry, outlineMaterial(0.035));
  // Seen faintly through a player who is in the way, so the ball is never lost.
  const ghost = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS * 1.06, 28, 20), new THREE.MeshBasicMaterial({ color: INK.ball, transparent: true, opacity: 0.45, depthFunc: THREE.GreaterDepth, depthWrite: false }));
  ghost.renderOrder = 5;
  const spot = new THREE.Mesh(
    new THREE.CircleGeometry(BALL_RADIUS * 1.15, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: INK.attack, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  scene.add(mesh, edge, ghost, spot);

  // Roll the ball along its real path once, then look the spin up. Scrubbing backwards still matches.
  const count = Math.ceil(goal.goal.duration * RATE) + 2;
  const spin: THREE.Quaternion[] = [new THREE.Quaternion()];
  const step = new THREE.Quaternion();
  const axis = new THREE.Vector3();
  for (let i = 1; i < count; i++) {
    const a = goal.ball((i - 1) / RATE);
    const b = goal.ball(i / RATE);
    const [dx, dz] = [b.x - a.x, b.y - a.y];
    const d = Math.min(Math.hypot(dx, dz), 0.5);
    const q = spin[i - 1].clone();
    // Air balls turn slower than rolling ones, or the pattern flickers.
    if (d > 1e-5) q.premultiply(step.setFromAxisAngle(axis.set(dz, 0, -dx).normalize(), (d / BALL_RADIUS) * (b.z > 0.3 ? 0.25 : 0.7)));
    spin.push(q);
  }

  return (t: number, close: boolean) => {
    const b = goal.ball(t);
    ghost.visible = !close;
    mesh.position.set(b.x, b.z + BALL_RADIUS, b.y);
    mesh.quaternion.copy(spin[Math.min(Math.max(Math.round(t * RATE), 0), count - 1)]);
    edge.position.copy(mesh.position);
    ghost.position.copy(mesh.position).setY(mesh.position.y + 0.03);
    spot.position.set(b.x, 0.04, b.y);
    spot.scale.setScalar(1 + Math.min(b.z, 8) * 0.12);
  };
}

/** A ball with twelve patches. White and dark unless the player picked another. */
export function ballTexture({ base, patch }: Kit3D["ball"] = { base: "#ffffff", patch: "#1d2230" }) {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [light, dim] = [[...rgb(base), 255], [...rgb(patch), 255]];
  const [w, h] = [512, 256];
  const c = document.createElement("canvas");
  [c.width, c.height] = [w, h];
  const ctx = c.getContext("2d")!;
  const g = (1 + Math.sqrt(5)) / 2;
  const centres = [-1, 1].flatMap((a) => [-g, g].flatMap((b) => [[0, a, b], [a, b, 0], [b, 0, a]])).map((v) => new THREE.Vector3(...(v as V3)).normalize());
  const image = ctx.createImageData(w, h);
  const p = new THREE.Vector3();
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [phi, theta] = [(x / w) * Math.PI * 2, (y / h) * Math.PI];
      p.set(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta));
      const dark = centres.some((v) => v.dot(p) > 0.93);
      image.data.set(dark ? dim : light, (y * w + x) * 4);
    }
  ctx.putImageData(image, 0, 0);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** Dots for a dribble, a line for a pass, a thick line for a shot. */
function createTrail(scene: THREE.Scene, goal: CompiledGoal, colour: string) {
  const dots: { t: number; x: number; y: number; big: boolean }[] = [];
  const lines: { from: number; to: number; mesh: THREE.Mesh; opacity: number; perSample: number; samples: number }[] = [];
  for (const s of goal.goal.ball) {
    if (s.type === "dribble") {
      let last: { x: number; y: number } | undefined;
      for (let t = s.from; t <= s.to; t += 1 / RATE) {
        const b = goal.ball(t);
        if (last && Math.hypot(b.x - last.x, b.y - last.y) < 0.62) continue;
        dots.push({ t, x: b.x, y: b.y, big: false });
        last = b;
      }
      for (const k of s.touches) dots.push({ ...k, big: true });
      continue;
    }
    const samples = 60;
    const curve = new THREE.CatmullRomCurve3(
      Array.from({ length: samples + 1 }, (_, i) => {
        const b = goal.ball(s.from + ((s.to - s.from) * i) / samples - (i === samples ? 1e-4 : 0));
        return new THREE.Vector3(b.x, b.z + 0.1, b.y);
      }),
    );
    if (curve.getLength() < 0.5) continue;
    const shot = s.type === "shot";
    const around = 6;
    const mesh = new THREE.Mesh(
      new THREE.TubeGeometry(curve, samples, shot ? 0.075 : 0.035, around),
      new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: shot ? 0.85 : 0.5 }),
    );
    scene.add(mesh);
    lines.push({ from: s.from, to: s.to, mesh, opacity: shot ? 0.85 : 0.5, perSample: around * 6, samples });
  }
  dots.sort((a, b) => a.t - b.t);
  const small = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.75, depthWrite: false }),
    Math.max(dots.length, 1),
  );
  small.frustumCulled = false;
  const m = new THREE.Matrix4();
  dots.forEach((d, i) => small.setMatrixAt(i, m.makeScale(d.big ? 0.17 : 0.06, 1, d.big ? 0.17 : 0.06).setPosition(d.x, d.big ? 0.036 : 0.034, d.y)));
  scene.add(small);

  // A wide soft copy of the shot, seen only when the line lights up.
  const halo = lines.length ? new THREE.Mesh(new THREE.TubeGeometry((lines[lines.length - 1].mesh.geometry as THREE.TubeGeometry).parameters.path, 60, 0.24, 6), new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })) : undefined;
  if (halo) scene.add(halo);

  const strength = (small.material as THREE.MeshBasicMaterial).opacity;

  /** `ink` fades the lines out of the way once the celebration starts. */
  return (t: number, ink: number, glow = 0) => {
    (small.material as THREE.MeshBasicMaterial).opacity = strength * ink;
    let n = 0;
    while (n < dots.length && dots[n].t <= t) n++;
    small.count = n;
    for (const l of lines) {
      const u = Math.min(Math.max((t - l.from) / (l.to - l.from), 0), 1);
      l.mesh.visible = u > 0;
      (l.mesh.material as THREE.MeshBasicMaterial).opacity = l.opacity * ink;
      // The tube is spaced by distance and the ball by time, so find the ball on it.
      const b = goal.ball(Math.min(t, l.to - 1e-4));
      l.mesh.geometry.setDrawRange(0, u >= 1 ? Infinity : tubeCount(l.mesh, b.x, b.y, l.samples) * l.perSample);
    }
    if (!halo) return;
    halo.visible = glow > 0;
    (halo.material as THREE.MeshBasicMaterial).opacity = 0.5 * glow;
    halo.geometry.setDrawRange(0, lines[lines.length - 1].mesh.visible ? lines[lines.length - 1].mesh.geometry.drawRange.count : 0);
  };
}

function tubeCount(mesh: THREE.Mesh, x: number, z: number, samples: number) {
  const path = (mesh.geometry as THREE.TubeGeometry).parameters.path;
  let best = 0;
  let near = Infinity;
  for (let i = 0; i <= samples; i++) {
    const p = path.getPointAt(i / samples);
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < near) [near, best] = [d, i];
  }
  return best;
}

/** An ink edge: the same shape, slightly swollen, seen from inside. */
function outlineMaterial(width: number) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { width: { value: width }, ink: { value: new THREE.Color(INK.attack) } },
    vertexShader: `
      uniform float width;
      void main() {
        mat4 m = modelViewMatrix;
        #ifdef USE_INSTANCING
          m = modelViewMatrix * instanceMatrix;
        #endif
        vec4 p = m * vec4(position, 1.0);
        // Undo the stretch of each part so the edge is even all round.
        vec3 s = vec3(dot(m[0].xyz, m[0].xyz), dot(m[1].xyz, m[1].xyz), dot(m[2].xyz, m[2].xyz));
        p.xyz += normalize(mat3(m) * (normal / max(s, vec3(1e-8)))) * width;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform vec3 ink;
      void main() {
        gl_FragColor = vec4(ink, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

type Shape = "limb" | "ball" | "torso";
type Parts = ReturnType<typeof createParts>;

/** All figures share three shapes, drawn in one go each. That keeps phones fast. */
function createParts(scene: THREE.Scene, players: number) {
  const torso = new THREE.LatheGeometry(
    [[0.001, 0], [0.7, 0], [0.76, 0.12], [0.74, 0.35], [0.95, 0.72], [1, 0.86], [0.8, 0.97], [0.35, 1.03], [0.001, 1.04]].map(([x, y]) => new THREE.Vector2(x, y - 0.5)),
    18,
  );
  const shapes: Record<Shape, { geometry: THREE.BufferGeometry; each: number }> = {
    limb: { geometry: new THREE.CylinderGeometry(0.82, 1, 1, 10), each: 15 },
    ball: { geometry: new THREE.SphereGeometry(1, 14, 10), each: 16 },
    torso: { geometry: torso, each: 2 },
  };
  const edge = outlineMaterial(0.028);
  const meshes = {} as Record<Shape, { mesh: THREE.InstancedMesh; outline: THREE.InstancedMesh }>;
  for (const name of Object.keys(shapes) as Shape[]) {
    const { geometry, each } = shapes[name];
    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial(), each * players);
    const outline = new THREE.InstancedMesh(geometry, edge, each * players);
    outline.instanceMatrix = mesh.instanceMatrix;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = true;
    mesh.frustumCulled = outline.frustumCulled = false;
    scene.add(mesh, outline);
    meshes[name] = { mesh, outline };
  }
  const [x, y, z, a, b] = [0, 0, 0, 0, 0].map(() => new THREE.Vector3());
  const matrix = new THREE.Matrix4();
  const colours = new Map<string, THREE.Color>();
  const colour = (c: string) => colours.get(c) ?? colours.set(c, new THREE.Color(c)).get(c)!;
  const put = (shape: Shape, c: string) => {
    const { mesh } = meshes[shape];
    mesh.setMatrixAt(mesh.count, matrix);
    mesh.setColorAt(mesh.count, colour(c));
    mesh.count++;
  };

  return {
    begin() {
      for (const m of Object.values(meshes)) m.mesh.count = 0;
    },
    end() {
      for (const m of Object.values(meshes)) {
        m.outline.count = m.mesh.count;
        m.mesh.instanceMatrix.needsUpdate = true;
        if (m.mesh.instanceColor) m.mesh.instanceColor.needsUpdate = true;
      }
    },
    /** A part between two joints. `flat` squashes it front to back, across `side`. */
    between(shape: "limb" | "torso", from: V3, to: V3, radius: number, c: string, side?: V3, flat = 1) {
      a.set(...from);
      b.set(...to);
      y.subVectors(b, a);
      const len = Math.max(y.length(), 1e-4);
      y.divideScalar(len);
      if (side) x.set(...side);
      else x.set(Math.abs(y.x) < 0.9 ? 1 : 0, 0, Math.abs(y.x) < 0.9 ? 0 : 1);
      z.crossVectors(x, y).normalize();
      x.crossVectors(y, z);
      const r = radius * FIGURE_SCALE;
      matrix.makeBasis(x.multiplyScalar(r), y.multiplyScalar(len), z.multiplyScalar(r * flat)).setPosition(a.add(b).multiplyScalar(0.5));
      put(shape, c);
    },
    round(at: V3, radius: number, c: string) {
      const r = radius * FIGURE_SCALE;
      matrix.makeScale(r, r, r).setPosition(...at);
      put("ball", c);
    },
  };
}

function lerp(a: V3, b: V3, w: number): V3 {
  return [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w];
}

/** Players nobody needs to follow are washed out towards the paper. */
function fade(c: string, key: boolean) {
  return key ? c : `#${new THREE.Color(c).lerp(new THREE.Color(INK.paper), 0.45).getHexString()}`;
}

/** Attackers wear plain dark ink. Defenders wear red with a white band, so colour is never the only clue. */
function dress(parts: Parts, j: Joints, side: "attack" | "defend", keeper: boolean, key: boolean) {
  const paint = (c: string) => fade(c, key);
  const colour = paint(keeper ? KEEPER : side === "attack" ? "#2b3a68" : INK.defend);
  const off = j.shirt > 0.5;
  const shirt = off ? paint(BASE_LAYER) : colour;
  const shorts = paint(keeper ? INK.attack : side === "attack" ? INK.attack : "#ffffff");
  const socks = paint(keeper ? KEEPER : side === "attack" ? "#ffffff" : INK.defend);
  const skin = paint(SKIN);
  const boots = paint("#20242f");

  parts.between("torso", lerp(j.pelvis, j.chest, -0.12), lerp(j.chest, j.neck, 0.75), 0.215, shirt, j.side, 0.62);
  if (side === "defend" && !keeper) parts.between("limb", lerp(j.pelvis, j.chest, 0.5), lerp(j.pelvis, j.chest, 0.78), 0.212, paint("#ffffff"), j.side, 0.66);
  parts.round(j.pelvis, 0.15, shorts);
  parts.between("limb", j.neck, j.head, 0.055, skin);
  parts.round(j.head, 0.15, skin);
  for (const s of [0, 1] as const) {
    parts.round(j.shoulder[s], 0.075, shirt);
    parts.between("limb", j.shoulder[s], j.elbow[s], 0.066, shirt);
    parts.round(j.elbow[s], 0.05, skin);
    parts.between("limb", j.elbow[s], j.hand[s], 0.048, keeper ? shirt : skin);
    parts.round(j.hand[s], keeper ? 0.085 : 0.056, keeper ? paint("#ffffff") : skin);
    parts.between("limb", j.hip[s], lerp(j.hip[s], j.knee[s], 0.62), 0.115, shorts);
    parts.between("limb", j.hip[s], j.knee[s], 0.08, skin);
    parts.round(j.knee[s], 0.07, skin);
    parts.between("limb", j.knee[s], j.ankle[s], 0.066, socks);
    parts.round(j.ankle[s], 0.06, boots);
    parts.between("limb", j.ankle[s], j.toe[s], 0.058, boots);
    parts.round(j.toe[s], 0.055, boots);
  }
  if (!off) return;
  // A plain shirt hanging from both hands.
  const [l, r] = j.hand;
  const top = lerp(l, r, 0.5);
  const drop = (p: V3, by: number): V3 => [p[0], p[1] - by * FIGURE_SCALE, p[2]];
  parts.between("torso", drop(top, 0.72), drop(top, -0.02), 0.27, colour, j.side, 0.2);
  for (const [s, hand] of [l, r].entries()) {
    const away = s ? 1 : -1;
    const cuff: V3 = [hand[0] + j.side[0] * 0.2 * away, hand[1], hand[2] + j.side[2] * 0.2 * away];
    parts.between("limb", drop(hand, 0.04), drop(cuff, 0.26), 0.085, colour);
  }
}
