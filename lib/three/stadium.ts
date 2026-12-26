import * as THREE from "three";
import { seeded } from "../engine/pitch-lines";

export type Look = "paper" | "day" | "night";

/** Metres of grass between the touchline and the first row. */
const EDGE = 6;
const ROWS = 15;
const ROW = { deep: 0.95, high: 0.62, first: 1.5 };
const SEAT = 0.92;

const COLOURS = {
  day: { sky: ["#3f8f9f", "#f2c66d", "#e8843a"], grass: ["#2f8a4b", "#287b43"], beyond: "#1f6238", concrete: "#c9b78f", roof: "#b5301f", haze: "#e9b566" },
  night: { sky: ["#070d1f", "#142349", "#2b3f74"], grass: ["#1c6841", "#165837"], beyond: "#0e3322", concrete: "#565468", roof: "#7d1d11", haze: "#16244a" },
};
const SCARVES = ["#d23f2c", "#f0b32f", "#f8efd8", "#e67a2c", "#2b3a68", "#7fb58d", "#1c1a17", "#b5301f"];
const FACES = ["#f1cfa3", "#d99a63", "#a86b3c", "#6b4226"];

export type Stadium = ReturnType<typeof createStadium>;

/** Striped grass and four packed stands. It is no real ground, and carries no sponsors. */
export function createStadium(scene: THREE.Scene, look: "day" | "night", anisotropy: number) {
  const c = COLOURS[look];
  scene.background = sky(c.sky);
  scene.fog = new THREE.Fog(c.haze, 90, 260);

  const turf = new THREE.Mesh(new THREE.PlaneGeometry(68 + EDGE * 2, 105 + EDGE * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: stripes(c.grass, anisotropy) }));
  turf.position.set(34, 0, 52.5);
  const beyond = new THREE.Mesh(new THREE.PlaneGeometry(500, 500).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c.beyond }));
  beyond.position.set(34, -0.05, 52.5);
  scene.add(turf, beyond);

  const clock = { value: 0 };
  const wild = { value: 0 };
  const crowd = crowdMaterial(clock, wild);
  const random = seeded(7);
  // Each stand is built facing +z with its front row on z = 0, then turned into place.
  const stands = [
    { at: [34, -EDGE], turn: 0, long: 68 + 2 * EDGE },
    { at: [34, 105 + EDGE], turn: Math.PI, long: 68 + 2 * EDGE },
    { at: [-EDGE, 52.5], turn: Math.PI / 2, long: 105 + 2 * EDGE },
    { at: [68 + EDGE, 52.5], turn: -Math.PI / 2, long: 105 + 2 * EDGE },
  ].map(({ at, turn, long }) => {
    const group = createStand(long, c, crowd, random);
    group.position.set(at[0], 0, at[1]);
    group.rotation.y = turn;
    scene.add(group);
    const inward = new THREE.Vector3(Math.sin(turn), 0, Math.cos(turn));
    return { group, inward };
  });
  for (const x of [-EDGE - 7, 68 + EDGE + 7]) for (const z of [-EDGE - 7, 105 + EDGE + 7]) scene.add(createFloodlight(x, z, look === "night"));

  const from = new THREE.Vector3();
  /** `noise` is 0 for a quiet crowd and 1 for a goal. */
  return (seconds: number, noise: number, camera: THREE.Vector3) => {
    clock.value = seconds;
    wild.value = noise;
    // A camera out among the seats looks through them.
    for (const s of stands) s.group.visible = from.copy(camera).sub(s.group.position).dot(s.inward) > 0.5;
  };
}

function createStand(long: number, c: (typeof COLOURS)["day"], crowd: THREE.Material, random: () => number) {
  const group = new THREE.Group();
  const depth = ROWS * ROW.deep;
  const top = ROW.first + ROWS * ROW.high;

  // Steps, drawn from the side and pulled out along the pitch.
  const side = new THREE.Shape();
  side.moveTo(0, 0);
  for (let r = 0; r < ROWS; r++) {
    side.lineTo(r * ROW.deep, ROW.first + r * ROW.high);
    side.lineTo((r + 1) * ROW.deep, ROW.first + r * ROW.high);
  }
  side.lineTo(depth, 0);
  const steps = new THREE.Mesh(
    new THREE.ExtrudeGeometry(side, { depth: long, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-long / 2, 0, 0),
    new THREE.MeshLambertMaterial({ color: c.concrete }),
  );
  group.add(steps);

  const wall = new THREE.Mesh(new THREE.BoxGeometry(long, top + 4.4, 0.4), new THREE.MeshLambertMaterial({ color: "#8a7a5a" }));
  wall.position.set(0, (top + 4.4) / 2, -depth - 0.2);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(long + 1, 0.35, depth * 0.85), new THREE.MeshLambertMaterial({ color: c.roof }));
  roof.position.set(0, top + 4.8, -depth * 0.6);
  roof.rotation.x = -0.1;
  group.add(wall, roof);
  // A striped edge along the front of the roof.
  ["#f0b32f", "#e67a2c", "#f8efd8"].forEach((color, i) => {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(long + 1, 0.42, 0.12), new THREE.MeshBasicMaterial({ color }));
    trim.position.set(0, top + 5.5 - i * 0.42, -depth * 0.175 + 0.05);
    group.add(trim);
  });
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.13, 1, 8), new THREE.MeshLambertMaterial({ color: "#f8efd8" }), Math.floor(long / 13) + 1);
  const m = new THREE.Matrix4();
  for (let i = 0; i < posts.count; i++) {
    const height = top + 4.8 - (ROW.first + ROW.high * 5);
    m.makeScale(1, height, 1).setPosition((i - (posts.count - 1) / 2) * 13, ROW.first + ROW.high * 5 + height / 2, -depth * 0.38);
    posts.setMatrixAt(i, m);
  }
  group.add(posts);

  // Boards round the pitch: plain stripes, never adverts.
  ["#d23f2c", "#f8efd8", "#0c3a29"].forEach((color, i) => {
    const board = new THREE.Mesh(new THREE.BoxGeometry(long, 0.34, 0.12), new THREE.MeshBasicMaterial({ color }));
    board.position.set(0, 0.95 - i * 0.34, 1.6);
    group.add(board);
  });

  const across = Math.floor((long - 1) / SEAT);
  const fans = new THREE.InstancedMesh(fanShape(), crowd, across * ROWS);
  const colour = new THREE.Color();
  const face = new Float32Array(across * ROWS * 3);
  let n = 0;
  for (let r = 0; r < ROWS; r++)
    for (let i = 0; i < across; i++) {
      // Leave stairways, and a few empty seats.
      if (i % 22 === 11 || random() < 0.07) continue;
      const size = 0.9 + random() * 0.22;
      m.makeScale(size, size, size).setPosition((i - (across - 1) / 2) * SEAT + (random() - 0.5) * 0.2, ROW.first + r * ROW.high, -(r + 0.55) * ROW.deep);
      fans.setMatrixAt(n, m);
      fans.setColorAt(n, colour.set(SCARVES[Math.floor(random() ** 1.4 * SCARVES.length)]));
      colour.set(FACES[Math.floor(random() * FACES.length)]).toArray(face, n * 3);
      n++;
    }
  fans.count = n;
  fans.geometry.setAttribute("face", new THREE.InstancedBufferAttribute(face, 3));
  fans.frustumCulled = false;
  group.add(fans);
  return group;
}

/** A body with a head on top. `skin` tells the shader which is which. */
function fanShape() {
  const body = new THREE.CylinderGeometry(0.17, 0.25, 0.75, 6).translate(0, 0.38, 0).toNonIndexed();
  const head = new THREE.IcosahedronGeometry(0.17, 0).translate(0, 0.94, 0);
  const g = new THREE.BufferGeometry();
  for (const [name, size] of [["position", 3], ["normal", 3]] as const)
    g.setAttribute(name, new THREE.Float32BufferAttribute([...body.getAttribute(name).array, ...head.getAttribute(name).array], size));
  g.setAttribute("skin", new THREE.Float32BufferAttribute([...Array(body.getAttribute("position").count).fill(0), ...Array(head.getAttribute("position").count).fill(1)], 1));
  body.dispose();
  head.dispose();
  return g;
}

/** Every fan jumps on their own beat, worked out on the graphics chip so thousands cost nothing. */
function crowdMaterial(clock: { value: number }, wild: { value: number }) {
  const material = new THREE.MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.clock = clock;
    shader.uniforms.wild = wild;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float clock; uniform float wild; attribute float skin; attribute vec3 face;")
      .replace("#include <color_vertex>", "#include <color_vertex>\nvColor.rgb = mix(vColor.rgb, face, skin);")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vec3 seat = instanceMatrix[3].xyz;
        float beat = fract(sin(dot(seat.xz, vec2(12.99, 78.23))) * 43758.5);
        transformed.y += (0.03 + 0.5 * wild) * abs(sin(clock * (2.4 + 3.0 * wild * (0.7 + 0.3 * beat)) + beat * 6.28));`,
      );
  };
  return material;
}

function createFloodlight(x: number, z: number, on: boolean) {
  const group = new THREE.Group();
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.7, 34, 8), new THREE.MeshLambertMaterial({ color: "#d9cdb0" }));
  mast.position.y = 17;
  const panel = new THREE.Mesh(new THREE.BoxGeometry(9, 6, 0.6), new THREE.MeshLambertMaterial({ color: "#3d3831" }));
  const lamps = new THREE.InstancedMesh(new THREE.CircleGeometry(0.78, 14), new THREE.MeshBasicMaterial({ color: on ? "#fffbe6" : "#fff0c0", fog: false }), 12);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 12; i++) lamps.setMatrixAt(i, m.makeTranslation((i % 4) * 2.1 - 3.15, Math.floor(i / 4) * 1.85 - 1.85, 0.32));
  const head = new THREE.Group();
  head.add(panel, lamps);
  if (on) {
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    glow.scale.set(34, 34, 1);
    glow.position.z = 1;
    head.add(glow);
  }
  head.position.y = 35;
  head.lookAt(34 - x, 0, 52.5 - z);
  group.add(mast, head);
  group.position.set(x, 0, z);
  return group;
}

function texture(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  [c.width, c.height] = [width, height];
  paint(c.getContext("2d")!);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

const sky = (stops: string[]) =>
  texture(4, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    stops.forEach((s, i) => g.addColorStop((i / (stops.length - 1)) * 0.6, s));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 256);
  });

const halo = () =>
  texture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,248,215,.75)");
    g.addColorStop(0.25, "rgba(255,240,190,.22)");
    g.addColorStop(1, "rgba(255,240,190,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });

/** Mown bands lined up with the edge of the box, with a little grain so it isn't flat. */
function stripes([a, b]: string[], anisotropy: number) {
  const scale = 10;
  const map = texture(512, (105 + EDGE * 2) * scale, (ctx) => {
    const { width: w, height: h } = ctx.canvas;
    const band = 5.5 * scale;
    ctx.fillStyle = a;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = b;
    for (let y = EDGE * scale - band * 2; y < h; y += band * 2) ctx.fillRect(0, y, w, band);
    const random = seeded(3);
    for (let i = 0; i < 16000; i++) {
      ctx.fillStyle = random() < 0.5 ? "rgba(255,255,210,.055)" : "rgba(0,40,20,.07)";
      ctx.fillRect(random() * w, random() * h, 2, 5);
    }
  });
  map.anisotropy = anisotropy;
  return map;
}
