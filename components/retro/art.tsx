import { useEffect, useRef, useState } from "react";

type V = [number, number, number];
const unit = ([x, y, z]: V): V => {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
};
const blend = (a: V, b: V, k: number): V => unit([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]);
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const G = (1 + Math.sqrt(5)) / 2;
const CORNERS: V[] = [-1, 1].flatMap((a) => [-G, G].flatMap((b): V[] => [[0, a, b], [a, b, 0], [b, 0, a]])).map(unit);
const near = (a: V) => CORNERS.filter((b) => b !== a && dot(a, b) > 0.4);

/** The black patches of a classic ball: one around each corner of an icosahedron. */
const PATCHES = CORNERS.map((c) => {
  const side = unit([c[1] - c[2] + 0.1, c[2] - c[0], c[0] - c[1]]);
  const u = unit([side[0] - dot(side, c) * c[0], side[1] - dot(side, c) * c[1], side[2] - dot(side, c) * c[2]]);
  const v: V = [c[1] * u[2] - c[2] * u[1], c[2] * u[0] - c[0] * u[2], c[0] * u[1] - c[1] * u[0]];
  return near(c)
    .sort((a, b) => Math.atan2(dot(a, v), dot(a, u)) - Math.atan2(dot(b, v), dot(b, u)))
    .map((n) => blend(c, n, 1 / 3));
});
const SEAMS = CORNERS.flatMap((a, i) => near(a).filter((b) => CORNERS.indexOf(b) > i).map((b) => [blend(a, b, 1 / 3), blend(a, b, 2 / 3)]));

function turn([x, y, z]: V, spin: number): V {
  const a = 0.42;
  const [x1, z1] = [x * Math.cos(spin) + z * Math.sin(spin), z * Math.cos(spin) - x * Math.sin(spin)];
  return [x1, y * Math.cos(a) - z1 * Math.sin(a), z1 * Math.cos(a) + y * Math.sin(a)];
}

/** A leather ball drawn from real geometry, so it can roll. */
export function Ball({ spin = 0.35 }: { spin?: number }) {
  const flat = (p: V) => {
    const [x, y, z] = turn(p, spin);
    const k = z < 0 ? 1 / Math.hypot(x, y) : 1;
    return `${(x * k * 98).toFixed(1)} ${(y * k * 98).toFixed(1)}`;
  };
  const front = (p: V) => turn(p, spin)[2];
  return (
    <g>
      <circle r="100" fill="#f8efd8" />
      {SEAMS.map(([a, b], i) => front(a) > 0 && front(b) > 0 && <path key={i} d={`M${flat(a)}L${flat(b)}`} stroke="#1c1a17" strokeWidth="3.5" strokeLinecap="round" />)}
      {PATCHES.map((p, i) => p.some((q) => front(q) > 0.02) && <path key={i} d={`M${p.map(flat).join("L")}Z`} fill="#1c1a17" stroke="#1c1a17" strokeWidth="3" strokeLinejoin="round" />)}
      <path d="M-62 78A100 100 0 0 0 92-38 108 108 0 0 1-62 78Z" fill="#6b4a22" opacity=".32" />
      <circle r="98.5" fill="none" stroke="#1c1a17" strokeWidth="4" />
    </g>
  );
}

const BANDS = ["#f0b32f", "#e67a2c", "#d23f2c", "#f8efd8"];

/** Seventies stripes that sweep in from the left and end in a rolling ball. */
export function Hero() {
  const [spin, setSpin] = useState(0.35);
  const frame = useRef(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    const roll = (now: number) => {
      const u = Math.min((now - start) / 1500, 1);
      setSpin(0.35 - (1 - u) ** 3 * 7);
      if (u < 1) frame.current = requestAnimationFrame(roll);
    };
    frame.current = requestAnimationFrame(roll);
    return () => cancelAnimationFrame(frame.current);
  }, []);
  return (
    <svg className="hero" viewBox="0 0 400 380" role="img" aria-label="An old leather football at the end of four curving stripes">
      <g fill="none" strokeWidth="27">
        {BANDS.map((c, i) => {
          const r = 74 + i * 26;
          return <path key={c} className="band" pathLength={1} d={`M-900 ${200 + r}H150A${r} ${r} 0 0 0 ${150 + r} 200V130`} stroke={c} />;
        })}
      </g>
      <ellipse cx="270" cy="222" rx="88" ry="16" fill="#0a3323" opacity=".35" />
      <g className="roller" transform="translate(263 122)">
        <Ball spin={spin} />
      </g>
    </svg>
  );
}

/** The picture on the scorer's card. It is nobody in particular, on purpose. */
export function CardArt({ solved }: { solved: boolean }) {
  const rays = Array.from({ length: 12 }, (_, i) => {
    const [a, b] = [(i / 12) * Math.PI * 2, ((i + 0.5) / 12) * Math.PI * 2];
    return `M60 74L${60 + Math.cos(a) * 150} ${74 + Math.sin(a) * 150}L${60 + Math.cos(b) * 150} ${74 + Math.sin(b) * 150}Z`;
  }).join("");
  return (
    <svg viewBox="0 0 120 140" className="art" aria-hidden="true">
      <rect width="120" height="140" fill={solved ? "#f0b32f" : "#b9b29c"} />
      <path d={rays} fill={solved ? "#e67a2c" : "#a59e88"} />
      <g fill="none" stroke="#1c1a17" strokeLinecap="round" strokeLinejoin="round">
        <path d={solved ? "M42 88L22 44M78 88L98 44" : "M42 90L30 122M78 90L90 122"} strokeWidth="19" />
        <path d={solved ? "M42 88L22 44M78 88L98 44" : "M42 90L30 122M78 90L90 122"} stroke="#d99a63" strokeWidth="13" />
        <path d={solved ? "M42 88L33 68M78 88L87 68" : "M42 90L37 104M78 90L83 104"} strokeWidth="21" />
        <path d={solved ? "M42 88L33 68M78 88L87 68" : "M42 90L37 104M78 90L83 104"} stroke="#155c40" strokeWidth="15" />
      </g>
      <path d="M36 82Q60 72 84 82L82 142H38Z" fill="#155c40" stroke="#1c1a17" strokeWidth="3" />
      <path d="M50 77L60 90L70 77" fill="#f8efd8" stroke="#1c1a17" strokeWidth="3" strokeLinejoin="round" />
      <circle cx="60" cy="54" r="18" fill="#d99a63" stroke="#1c1a17" strokeWidth="3" />
      <path d="M41 56Q38 30 60 30T79 56Q74 44 60 45T41 56Z" fill="#1c1a17" />
    </svg>
  );
}
