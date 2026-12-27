import * as THREE from "three";
import { bootsFor, type Outfit } from "../game/outfit";
import { FIGURE_SCALE, type Joints, type V3 } from "./figure";
import { outlineMaterial } from "./outline";

const K = FIGURE_SCALE;
const add = (a: V3, b: V3, w = 1): V3 => [a[0] + b[0] * w, a[1] + b[1] * w, a[2] + b[2] * w];
const mix = (a: V3, b: V3, w: number): V3 => [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w];

/** The shirt, unrolled. The middle of the back is at both ends, the middle of the front is in the centre. */
function shirtCanvas(o: Outfit) {
  const [w, h] = [1024, 512];
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const x = c.getContext("2d")!;
  x.fillStyle = o.shirt;
  x.fillRect(0, 0, w, h);
  x.fillStyle = x.strokeStyle = o.second;
  if (o.pattern === "stripes") for (let i = 0; i < 16; i += 2) x.fillRect(i * 64 - 32, 0, 64, h);
  if (o.pattern === "pinstripes") for (let i = 0; i < 32; i++) x.fillRect(i * 32 - 3, 0, 6, h);
  if (o.pattern === "hoops") for (let i = 0; i < 6; i += 2) x.fillRect(0, i * 86 + 20, w, 86);
  if (o.pattern === "halves") x.fillRect(w / 2, 0, w / 2, h);
  if (o.pattern === "fade") {
    const fade = x.createLinearGradient(0, h * 0.2, 0, h);
    fade.addColorStop(0, `${o.second}00`);
    fade.addColorStop(1, o.second);
    x.fillStyle = fade;
    x.fillRect(0, 0, w, h);
  }
  if (o.pattern === "sash" || o.pattern === "chevron")
    for (const middle of [0, w / 2, w]) {
      const back = middle !== w / 2;
      x.lineWidth = 84;
      x.lineJoin = "miter";
      x.beginPath();
      if (o.pattern === "sash") {
        x.moveTo(middle - (back ? -230 : 230), -20);
        x.lineTo(middle + (back ? -230 : 230), h + 20);
      } else {
        x.moveTo(middle - 256, 70);
        x.lineTo(middle, 235);
        x.lineTo(middle + 256, 70);
      }
      x.stroke();
    }
  // Collar, then the name and number, on whichever of cream and ink stands out more.
  x.fillStyle = o.second;
  x.fillRect(0, 0, w, 20);
  const light = (hex: string) => [1, 3, 5].reduce((s, i, k) => s + parseInt(hex.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][k], 0);
  const dark = light(o.shirt) > 140;
  x.fillStyle = dark ? "#1c1a17" : "#fffaf0";
  x.strokeStyle = dark ? "#fffaf0" : "#1c1a17";
  x.textAlign = "center";
  x.lineJoin = "round";
  const write = (text: string, size: number, at: number, y: number, most: number) => {
    x.font = `700 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    x.lineWidth = size / 9;
    x.strokeText(text, at, y, most);
    x.fillText(text, at, y, most);
  };
  for (const at of [0, w]) {
    write(String(o.number), 230, at, 410, 290);
    if (o.name) write(o.name, 78, at, 200, 320);
  }
  write(String(o.number), 84, w / 2 + 96, 205, 90);
  return c;
}

/** A figure in the player's own kit. It takes the same joints as everyone on the pitch. */
export function createPlayer(outfit: Outfit) {
  const group = new THREE.Group();
  const boots = bootsFor(outfit);
  const edge = outlineMaterial(0.022);
  const materials = new Map<string, THREE.MeshPhongMaterial>();
  const paint = (colour: string, shine = 8) => {
    const key = colour + shine;
    return materials.get(key) ?? materials.set(key, new THREE.MeshPhongMaterial({ color: colour, specular: shine > 20 ? "#888888" : "#222222", shininess: shine })).get(key)!;
  };
  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D = group, outlined = true) => {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = true;
    if (outlined) m.add(new THREE.Mesh(geometry, edge));
    parent.add(m);
    return m;
  };
  const tube = (top: number, bottom: number) => new THREE.CylinderGeometry(top, bottom, 1, 20);
  const globe = new THREE.SphereGeometry(1, 24, 18);

  const torsoShape = new THREE.LatheGeometry(
    [[0.72, 0], [0.76, 0.1], [0.74, 0.35], [0.95, 0.72], [1, 0.84], [0.86, 0.95], [0.44, 1.02], [0.3, 1.03]].map(([x, y]) => new THREE.Vector2(x, y - 0.5)),
    40,
  );
  const map = new THREE.CanvasTexture(shirtCanvas(outfit));
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 4;
  const cloth = new THREE.MeshPhongMaterial({ map, specular: "#1a1a1a", shininess: 6, side: THREE.DoubleSide });
  const torso = mesh(torsoShape, cloth);

  const sleeve = paint(outfit.shirt);
  const sleeves = [0, 1].map((s) => (outfit.pattern === "halves" && s === 0 ? paint(outfit.second) : sleeve));
  const [second, skin, shorts, socks] = [outfit.second, outfit.skin, outfit.shorts, outfit.socks].map((c) => paint(c));
  const limb = tube(0.84, 1);
  const pelvis = mesh(globe, shorts);
  const waist = mesh(tube(1, 1.04), shorts);
  const neck = mesh(limb, skin);
  const arms = [0, 1].map((s) => ({
    cap: mesh(globe, sleeves[s]), upper: mesh(limb, sleeves[s]), cuff: mesh(tube(1, 1), second), bare: mesh(limb, skin), elbow: mesh(globe, skin), lower: mesh(limb, skin), hand: mesh(globe, skin),
  }));
  const legs = [0, 1].map(() => ({
    short: mesh(tube(1.16, 0.96), shorts), hem: mesh(tube(1, 1), second), thigh: mesh(limb, skin), knee: mesh(globe, skin), sock: mesh(tube(0.72, 1.1), socks), band: mesh(tube(1, 1), second), boot: new THREE.Group(),
  }));

  // Boots point along -z with the ankle at the origin, in metres before scaling.
  const [upper, accent, sole] = [paint(boots.upper, 60), paint(boots.accent, 40), paint(boots.sole, 40)];
  const last = new THREE.Shape();
  last.moveTo(0, -0.21);
  last.bezierCurveTo(0.052, -0.21, 0.06, -0.12, 0.05, -0.05);
  last.bezierCurveTo(0.042, 0.0, 0.05, 0.075, 0, 0.078);
  last.bezierCurveTo(-0.05, 0.075, -0.042, 0.0, -0.05, -0.05);
  last.bezierCurveTo(-0.06, -0.12, -0.052, -0.21, 0, -0.21);
  const plate = new THREE.ExtrudeGeometry(last, { depth: 0.018, bevelEnabled: false, curveSegments: 14 }).rotateX(Math.PI / 2);
  const shell = bootShell();
  const stud = new THREE.ConeGeometry(0.012, 0.03, 8).rotateX(Math.PI);
  for (const { boot } of legs) {
    mesh(shell, upper, boot);
    const s = mesh(plate, sole, boot);
    s.position.y = -0.062;
    for (const [x, z] of [[-0.03, 0.05], [0.03, 0.05], [-0.036, -0.09], [0.036, -0.09], [-0.026, -0.155], [0.026, -0.155]]) mesh(stud, accent, boot, false).position.set(x, -0.092, z);
    // Laces run up the front, over an accent panel.
    for (let i = 0; i < 4; i++) {
      const lace = mesh(new THREE.CapsuleGeometry(0.005, 0.04, 4, 8).rotateZ(Math.PI / 2), accent, boot, false);
      lace.position.set(0, -0.004 + i * 0.012, -0.108 + i * 0.024);
    }
    const flash = new THREE.CatmullRomCurve3([[0.047, -0.045, 0.045], [0.052, -0.012, 0.0], [0.053, -0.04, -0.06], [0.05, -0.022, -0.11]].map((p) => new THREE.Vector3(...(p as V3))));
    for (const side of [1, -1]) {
      const line = mesh(new THREE.TubeGeometry(flash, 20, 0.0075, 8), accent, boot, false);
      line.scale.x = side;
    }
    const collar = mesh(tube(boots.high ? 0.05 : 0.049, 0.05), boots.high ? upper : accent, boot);
    collar.scale.y = boots.high ? 0.1 : 0.02;
    collar.position.set(0, boots.high ? 0.075 : 0.042, 0.022);
    if (boots.tongue) {
      const flap = mesh(new THREE.BoxGeometry(0.062, 0.012, 0.075), accent, boot);
      flap.position.set(0, 0.038, -0.062);
      flap.rotation.x = -0.5;
    }
    boot.scale.setScalar(K * 1.12);
    group.add(boot);
  }

  const head = new THREE.Group();
  group.add(head);
  buildHead(outfit, head, mesh, skin, paint);

  const [a, b, x, y, z] = [0, 0, 0, 0, 0].map(() => new THREE.Vector3());
  const basis = new THREE.Matrix4();
  const place = (m: THREE.Object3D, from: V3, to: V3, radius: number, side: V3, flat = 1) => {
    a.set(...from);
    b.set(...to);
    y.subVectors(b, a);
    const len = Math.max(y.length(), 1e-4);
    y.divideScalar(len);
    x.set(...side);
    z.crossVectors(x, y);
    if (z.lengthSq() < 1e-4) z.set(0, 0, 1);
    z.normalize();
    x.crossVectors(y, z);
    m.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
    m.scale.set(radius * K, len, radius * K * flat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
  };
  const round = (m: THREE.Object3D, at: V3, radius: number) => {
    m.position.set(...at);
    m.scale.setScalar(radius * K);
  };

  function pose(j: Joints) {
    const { side } = j;
    place(torso, mix(j.pelvis, j.chest, -0.1), mix(j.chest, j.neck, 0.78), 0.215, side, 0.64);
    place(waist, mix(j.pelvis, j.chest, -0.28), mix(j.pelvis, j.chest, 0.02), 0.168, side, 0.74);
    place(pelvis, mix(j.pelvis, j.chest, -0.52), mix(j.pelvis, j.chest, -0.12), 0.165, side, 0.76);
    pelvis.scale.y *= 0.75;
    place(neck, j.neck, j.head, 0.056, side);
    for (const s of [0, 1] as const) {
      const arm = arms[s];
      const [sh, el, ha] = [j.shoulder[s], j.elbow[s], j.hand[s]];
      round(arm.cap, sh, 0.08);
      place(arm.upper, mix(sh, el, 0.72), sh, 0.076, side);
      place(arm.cuff, mix(sh, el, 0.76), mix(sh, el, 0.68), 0.079, side);
      place(arm.bare, el, sh, 0.05, side);
      round(arm.elbow, el, 0.046);
      place(arm.lower, ha, el, 0.047, side);
      round(arm.hand, ha, 0.054);
      const leg = legs[s];
      const [hi, kn, an, to] = [j.hip[s], j.knee[s], j.ankle[s], j.toe[s]];
      place(leg.short, mix(hi, kn, 0.68), hi, 0.112, side);
      place(leg.hem, mix(hi, kn, 0.72), mix(hi, kn, 0.65), 0.132, side);
      place(leg.thigh, kn, hi, 0.08, side);
      round(leg.knee, kn, 0.068);
      place(leg.sock, an, mix(an, kn, 0.86), 0.066, side);
      place(leg.band, mix(an, kn, 0.8), mix(an, kn, 0.88), 0.075, side);
      // The boot lies along the foot, sole down.
      z.set(an[0] - to[0], an[1] - to[1], an[2] - to[2]).normalize();
      x.set(...side);
      y.crossVectors(z, x).normalize();
      if (y.y < 0 && Math.abs(z.y) < 0.8) y.negate();
      x.crossVectors(y, z);
      leg.boot.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
      leg.boot.position.set(...an);
    }
    y.set(j.head[0] - j.neck[0], j.head[1] - j.neck[1], j.head[2] - j.neck[2]).normalize();
    x.set(...side);
    z.crossVectors(x, y).normalize();
    x.crossVectors(y, z);
    head.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
    head.position.set(...j.head);
    head.scale.setScalar(K);
  }

  function dispose() {
    group.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
    materials.forEach((m) => m.dispose());
    map.dispose();
    cloth.dispose();
    edge.dispose();
  }
  return { group, pose, dispose };
}

/** The top of a boot: an oval that narrows towards the toe and rises at the heel. */
function bootShell() {
  const g = new THREE.SphereGeometry(1, 28, 18);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const f = (1 - z) / 2; // 0 at the heel, 1 at the toe
    const width = 0.05 + 0.009 * Math.sin(f * Math.PI * 1.15) - 0.008 * f * f;
    const top = 0.1 - 0.075 * Math.min(Math.max((f - 0.22) / 0.6, 0), 1) ** 0.8;
    p.setXYZ(i, x * width, y > 0 ? -0.045 + y * top : -0.045 + y * 0.02, -0.067 + z * 0.143);
  }
  g.computeVertexNormals();
  return g;
}

type Mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, parent?: THREE.Object3D, outlined?: boolean) => THREE.Mesh;

/** A head facing -z. Nobody in particular. */
function buildHead(o: Outfit, head: THREE.Group, mesh: Mesh, skin: THREE.Material, paint: (c: string) => THREE.Material) {
  const R = 0.135;
  const ball = (r: number) => new THREE.SphereGeometry(r, 20, 16);
  const skull = mesh(ball(R), skin, head);
  skull.scale.set(0.93, 1.1, 1);
  for (const s of [-1, 1]) {
    mesh(ball(0.028), skin, head).position.set(s * R * 0.93, -0.01, 0.01);
    const eye = mesh(ball(0.0145), paint("#1c1a17"), head, false);
    eye.position.set(s * 0.045, 0.012, -R * 0.93);
    const brow = mesh(new THREE.CapsuleGeometry(0.0065, 0.03, 4, 8).rotateZ(Math.PI / 2 - s * 0.12), paint(o.hairColour), head, false);
    brow.position.set(s * 0.045, 0.045, -R * 0.94);
  }
  mesh(ball(0.017), skin, head, false).position.set(0, -0.018, -R * 1.01);
  const smile = mesh(new THREE.TorusGeometry(0.03, 0.005, 6, 14, Math.PI * 0.8).rotateZ(Math.PI * 1.1), paint("#6b2a20"), head, false);
  smile.position.set(0, -0.046, -R * 0.93);

  if (o.hair === "none") return;
  const hair = paint(o.hairColour);
  // A cap that leaves the face clear, tipped back.
  const cap = (r: number, reach: number) => {
    const m = mesh(new THREE.SphereGeometry(r, 26, 14, 0, Math.PI * 2, 0, reach), hair, head);
    m.rotation.x = 0.42;
    m.scale.set(0.95, 1.1, 1.02);
    m.position.y = 0.006;
    return m;
  };
  cap(R * (o.hair === "buzz" ? 1.035 : 1.08), o.hair === "buzz" ? 1.35 : 1.42);
  if (o.hair === "short") {
    for (let i = 0; i < 7; i++) {
      const tuft = mesh(ball(0.034), hair, head);
      tuft.position.set((i - 3) * 0.028, 0.125 - Math.abs(i - 3) * 0.009, -0.07 - (i % 2) * 0.012);
      tuft.scale.set(1, 0.8, 1.3);
    }
  }
  if (o.hair === "curls")
    for (let i = 0; i < 46; i++) {
      // Evenly spread points, kept off the face.
      const [v, turn] = [1 - (i / 45) * 1.15, i * 2.39996];
      const r = Math.sqrt(Math.max(1 - v * v, 0));
      const [x, y, z] = [Math.cos(turn) * r, v, Math.sin(turn) * r];
      if (z < -0.35 && y < 0.55) continue;
      mesh(new THREE.SphereGeometry(0.042, 10, 8), hair, head).position.set(x * R * 1.08, y * R * 1.2 + 0.012, z * R * 1.1);
    }
  if (o.hair === "bun") mesh(ball(0.06), hair, head).position.set(0, 0.15, 0.085);
  if (o.hair === "ponytail") {
    mesh(ball(0.036), paint(o.second), head).position.set(0, 0.06, 0.15);
    const tail = new THREE.CatmullRomCurve3([[0, 0.06, 0.15], [0, 0.05, 0.22], [0, -0.05, 0.245], [0, -0.17, 0.2]].map((p) => new THREE.Vector3(...(p as V3))));
    const m = mesh(new THREE.TubeGeometry(tail, 18, 0.036, 10), hair, head);
    m.scale.x = 1.1;
    mesh(ball(0.036), hair, head).position.set(0, -0.17, 0.2);
  }
  if (o.hair === "mohawk")
    for (let i = 0; i < 9; i++) {
      const a = -0.75 + i * 0.27;
      const spike = mesh(new THREE.ConeGeometry(0.032, 0.09, 8), hair, head);
      spike.position.set(0, Math.cos(a) * R * 1.32, Math.sin(a) * R * 1.25);
      spike.rotation.x = a;
    }
}

/** Standing at ease with a foot on the ball, breathing. Faces -z. Metres, at the size figures are drawn. */
export function standing(t: number): Joints {
  const breath = Math.sin(t * 1.7) * 0.006;
  const sway = Math.sin(t * 0.8) * 0.008;
  const at = (right: number, up: number, front: number): V3 => [right * K, up * K, -front * K];
  const lift = (p: V3): V3 => add(p, [sway * K, breath * K, 0]);
  return {
    side: [1, 0, 0],
    shirt: 0,
    pelvis: lift(at(0, 0.95, 0)), chest: lift(at(0, 1.28, 0.02)), neck: lift(at(0, 1.45, 0.01)), head: lift(at(0, 1.66, 0.03)),
    shoulder: [lift(at(-0.21, 1.37, 0)), lift(at(0.21, 1.37, 0))],
    elbow: [lift(at(-0.36, 1.14, -0.05)), lift(at(0.36, 1.14, -0.05))],
    hand: [lift(at(-0.21, 0.98, 0.07)), lift(at(0.38, 0.9, 0.06))],
    hip: [lift(at(-0.1, 0.92, 0)), lift(at(0.1, 0.92, 0))],
    knee: [at(-0.115, 0.52, 0.03), at(0.15, 0.62, 0.26)],
    ankle: [at(-0.125, 0.11, 0), at(0.17, 0.345, 0.17)],
    toe: [at(-0.14, 0.05, 0.16), at(0.18, 0.31, 0.33)],
  };
}
