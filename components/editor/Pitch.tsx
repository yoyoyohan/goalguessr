import { type PointerEvent, useEffect, useMemo, useRef, useState, type WheelEvent } from "react";
import type { CompiledGoal } from "@/lib/engine/compile";
import { PITCH } from "@/lib/engine/pitch";
import type { Problem } from "@/lib/engine/checks";
import { faceAt, keyTimes, nameOf } from "@/lib/editor/edit";

type Props = {
  goal: CompiledGoal;
  t: number;
  selected: string;
  problems: Problem[];
  touching: boolean;
  playing: boolean;
  onSelect: (id: string) => void;
  onGrab: () => void;
  onDrag: (id: string, x: number, y: number) => void;
  onFace: (id: string, degrees: number) => void;
  onDrop: () => void;
  onTouch: (x: number, y: number) => void;
  onSeek: (t: number) => void;
};

const { width: W, length: L, centreX: C, boxWidth, boxDepth, sixWidth, sixDepth, spot, circle } = PITCH;
const DIP = Math.acos((boxDepth - spot) / circle);
const HALF = `M0 0H${W}M${C - boxWidth / 2} 0V${boxDepth}H${C + boxWidth / 2}V0M${C - sixWidth / 2} 0V${sixDepth}H${C + sixWidth / 2}V0M${C - Math.sin(DIP) * circle} ${boxDepth}A${circle} ${circle} 0 0 0 ${C + Math.sin(DIP) * circle} ${boxDepth}M${C} ${spot - 0.01}V${spot + 0.01}`;
const GHOSTS = [-0.4, -0.2, 0.2, 0.4];

/** The pitch from above, in metres. Drag anything on it, drag the grass to look around, scroll to zoom. */
export function Pitch({ goal, t, selected, problems, touching, playing, onSelect, onGrab, onDrag, onFace, onDrop, onTouch, onSeek }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [shape, setShape] = useState(1);
  const [span, setSpan] = useState(34);
  const [follow, setFollow] = useState(true);
  const [centre, setCentre] = useState({ x: 34, y: 20 });
  const held = useRef<{ id: string; dx: number; dy: number } | { face: string } | { pan: true; x: number; y: number }>(null);
  const [holding, setHolding] = useState(false);
  const ball = goal.ball(t);
  const end = goal.goal.duration;

  useEffect(() => {
    const el = svg.current!;
    const watch = new ResizeObserver(() => setShape(el.clientHeight / Math.max(el.clientWidth, 1)));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  // Follow the ball, then the scorer once it is in, averaged over a moment so the view glides.
  const hero = goal.players.find((p) => p.data.id === "scorer");
  const middle = () => {
    const spots = [-0.4, -0.2, 0, 0.2, 0.4].map((d) => {
      const at = Math.min(Math.max(t + d, 0), end);
      return at > goal.goalTime + 0.6 && hero ? hero.position(at) : goal.ball(at);
    });
    return { x: spots.reduce((n, p) => n + p.x, 0) / 5, y: spots.reduce((n, p) => n + p.y, 0) / 5 };
  };
  // Hold still while something is being dragged.
  const view = follow && !holding ? middle() : centre;

  // Marks stay the same size on screen, however far you zoom.
  const u = span / 34;
  const high = span * shape;
  const box = `${view.x - span / 2} ${view.y - high / 2} ${span} ${high}`;
  const metres = (e: PointerEvent) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  };

  /** What is at this spot. Whatever is already chosen wins, so a ball at a player's feet does not get in the way. */
  const under = (p: { x: number; y: number }) => {
    const near = [{ id: "ball", at: ball, r: 0.55 }, ...goal.players.map((q) => ({ id: q.data.id, at: q.position(t), r: 0.95 }))]
      .map((q) => ({ id: q.id, d: Math.hypot(q.at.x - p.x, q.at.y - p.y) / (q.r * u) }))
      .filter((q) => q.d < 1)
      .sort((a, b) => a.d - b.d);
    return (near.find((q) => q.id === selected) ?? near[0])?.id;
  };

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button) return;
    const p = metres(e);
    if (touching) return onTouch(p.x, p.y);
    const id = under(p);
    svg.current!.setPointerCapture(e.pointerId);
    if (!id) {
      setCentre(view);
      held.current = { pan: true, ...p };
      return;
    }
    const at = id === "ball" ? ball : goal.players.find((q) => q.data.id === id)!.position(t);
    held.current = { id, dx: at.x - p.x, dy: at.y - p.y };
    setCentre(view);
    setHolding(true);
    onSelect(id);
    onGrab();
  };
  const turn = (e: PointerEvent, id: string) => {
    if (e.button || touching) return;
    e.stopPropagation();
    svg.current!.setPointerCapture(e.pointerId);
    held.current = { face: id };
    setCentre(view);
    setHolding(true);
    onGrab();
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const h = held.current;
    if (!h) return;
    const p = metres(e);
    if ("pan" in h) {
      setFollow(false);
      setCentre((c) => ({ x: c.x + h.x - p.x, y: c.y + h.y - p.y }));
    } else if ("face" in h) {
      const at = goal.players.find((q) => q.data.id === h.face)!.position(t);
      onFace(h.face, (Math.atan2(p.y - at.y, p.x - at.x) * 180) / Math.PI + 90);
    } else onDrag(h.id, p.x + h.dx, p.y + h.dy);
  };
  const up = () => {
    if (held.current && !("pan" in held.current)) onDrop();
    held.current = null;
    setHolding(false);
  };
  const zoom = (k: number) => setSpan((s) => Math.min(Math.max(s * k, 9), 110));

  const path = (at: (t: number) => { x: number; y: number }, from: number, to: number) => {
    let d = "";
    for (let u = Math.max(0, from); u <= Math.min(end, to); u += 0.05) d += `${d ? "L" : "M"}${at(u).x.toFixed(2)} ${at(u).y.toFixed(2)}`;
    return d;
  };
  const trail = useMemo(() => path(goal.ball, 0, goal.goalTime), [goal]);
  const chosen = goal.players.find((p) => p.data.id === selected);
  const track = useMemo(() => (chosen ? path(chosen.position, 0, end) : ""), [chosen, end]);
  const at = selected === "ball" ? goal.ball : chosen?.position;
  const wrong = new Set(problems.filter((p) => Math.abs(p.t - t) < 0.25).map((p) => p.player));

  return (
    <div className={`pitch ${touching ? "touching" : ""}`}>
      <svg ref={svg} viewBox={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={(e: WheelEvent) => zoom(Math.exp(e.deltaY * 0.0015))}>
        <rect x={-60} y={-60} width={W + 120} height={L + 120} fill="#f7f1df" />
        <g fill="none" stroke="#a49a80" strokeWidth={0.12} strokeLinecap="round">
          <path d={HALF} />
          <path d={HALF} transform={`translate(0 ${L}) scale(1 -1)`} />
          <path d={`M0 0V${L}M${W} 0V${L}M0 ${L / 2}H${W}`} />
          <circle cx={C} cy={L / 2} r={circle} />
          <path d={`M${PITCH.leftPost} 0V${-PITCH.netDepth}H${PITCH.rightPost}V0`} stroke="#1c1a17" strokeWidth={0.18} />
        </g>
        <path d={trail} fill="none" stroke="#1f5fd6" strokeOpacity={0.4} strokeWidth={0.14 * u} />
        {track && <path d={track} fill="none" stroke="#1c1a17" strokeOpacity={0.45} strokeWidth={0.12 * u} strokeDasharray={`${0.5 * u} ${0.35 * u}`} />}
        {at &&
          keyTimes(goal.goal, selected).map((k) => (
            <circle key={k} className="key" cx={at(k).x} cy={at(k).y} r={0.26 * u} fill={Math.abs(k - t) < 0.02 ? "#f0b32f" : "#fff"} stroke={selected === "ball" ? "#1f5fd6" : "#1c1a17"} strokeWidth={0.08 * u} onPointerDown={(e) => { if (touching) return; e.stopPropagation(); onSeek(k); }}>
              <title>{`${k.toFixed(2)}s`}</title>
            </circle>
          ))}
        {!playing &&
          goal.players.map((p) =>
            GHOSTS.map((g) => {
              if (t + g < 0 || t + g > end) return null;
              const q = p.position(t + g);
              return <circle key={`${p.data.id}${g}`} cx={q.x} cy={q.y} r={0.34 * u} fill={p.data.side === "attack" ? "#22355f" : "#c5302b"} opacity={g < 0 ? 0.13 : 0.24} />;
            }),
          )}
        {goal.players.map((p) => {
          const f = p.frame(t);
          const q = p.position(t);
          const { id, side, role, label, key } = p.data;
          const fill = role === "keeper" ? "#e0a21b" : side === "attack" ? "#22355f" : "#c5302b";
          return (
            <g key={id} data-id={id} className="man" transform={`translate(${q.x} ${q.y}) scale(${u})`}>
              {wrong.has(id) && <circle r={1.35} fill="none" stroke="#d23f2c" strokeWidth={0.2} strokeDasharray=".5 .3" />}
              {id === selected && <circle r={1.1} fill="#f0b32f" />}
              <path d={`M${Math.cos(f.facing) * 1.15} ${Math.sin(f.facing) * 1.15}L0 0`} stroke={fill} strokeWidth={0.3} strokeLinecap="round" />
              {side === "attack" ? <circle r={0.72} fill={fill} stroke="#fff" strokeWidth={0.12} /> : <rect x={-0.66} y={-0.66} width={1.32} height={1.32} rx={0.2} fill={fill} stroke="#fff" strokeWidth={0.12} />}
              {(key || id === selected) && (
                <text y={2.05} textAnchor="middle" fontSize={0.95} fontWeight={600} fill="#1c1a17" stroke="#f7f1df" strokeWidth={0.28} paintOrder="stroke">
                  {label ? label.split(" ").at(-1) : nameOf(goal.goal, id)}
                </text>
              )}
            </g>
          );
        })}
        {chosen && !playing && (() => {
          const { x, y } = chosen.position(t);
          const set = chosen.data.faces?.[faceAt(goal.goal, selected, t)]?.at;
          const way = typeof set === "number" ? ((set - 90) * Math.PI) / 180 : chosen.frame(t).facing;
          return (
            <g className="turn" transform={`translate(${x} ${y}) scale(${u}) rotate(${(way * 180) / Math.PI})`} onPointerDown={(e) => turn(e, selected)}>
              <title>Drag to turn the player</title>
              <circle cx={2.3} r={0.8} fill="transparent" />
              <path d="M1.2 0H2" stroke="#1c1a17" strokeWidth={0.14} />
              <path d="M1.95 -.5L2.8 0L1.95 .5Z" fill={set === undefined ? "#fff" : "#f0b32f"} stroke="#1c1a17" strokeWidth={0.14} strokeLinejoin="round" />
            </g>
          );
        })()}
        <g data-id="ball" className="man" transform={`translate(${ball.x} ${ball.y}) scale(${u})`}>
          <circle r={0.62} fill="transparent" />
          {selected === "ball" && <circle r={0.6} fill="#f0b32f" />}
          <circle r={0.34 + Math.min(ball.z, 6) * 0.04} fill="#fff" stroke="#1c1a17" strokeWidth={0.13} />
        </g>
      </svg>
      <div className="zoom">
        <button onClick={() => zoom(0.8)} aria-label="Zoom in">+</button>
        <button onClick={() => zoom(1.25)} aria-label="Zoom out">&minus;</button>
        <button aria-pressed={follow} onClick={() => { setCentre(view); setFollow(!follow); }}>Follow ball</button>
      </div>
      {touching && <p className="hint">Click where the ball is touched at {t.toFixed(2)}s</p>}
    </div>
  );
}
