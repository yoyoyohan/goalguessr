import { memo, type PointerEvent, useRef } from "react";
import type { Problem } from "@/lib/engine/checks";
import type { Goal } from "@/lib/goals/schema";
import { keyTimes, nameOf } from "@/lib/editor/edit";

type Props = {
  goal: Goal;
  t: number;
  selected: string;
  problems: Problem[];
  onSeek: (t: number) => void;
  onSelect: (id: string) => void;
  onGrab: () => void;
  onKey: (from: number, to: number) => void;
  onDrop: () => void;
};

/** One row for the ball and one for each player. The chosen row's points can be dragged in time. */
export function Timeline(props: Props) {
  const { goal, t, onSeek } = props;
  const area = useRef<HTMLDivElement>(null);
  const time = (e: PointerEvent) => {
    const r = area.current!.getBoundingClientRect();
    return Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1) * goal.duration;
  };
  const scrub = (e: PointerEvent) => e.buttons === 1 && onSeek(time(e));
  return (
    <div className="timeline">
      <div className="ruler">
        <span>{t.toFixed(2)}s</span>
        <div ref={area} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); onSeek(time(e)); }} onPointerMove={scrub}>
          {Array.from({ length: Math.floor(goal.duration) + 1 }, (_, i) => (
            <i key={i} style={{ left: `${(i / goal.duration) * 100}%` }}>
              {i}
            </i>
          ))}
          <b className="head" style={{ left: `${(t / goal.duration) * 100}%` }} />
        </div>
      </div>
      <div className="rows">
        <Rows {...pick(props)} time={time} />
        <div className="line">
          <b style={{ left: `${(t / goal.duration) * 100}%` }} />
        </div>
      </div>
    </div>
  );
}

const pick = ({ goal, selected, problems, onSeek, onSelect, onGrab, onKey, onDrop }: Props) => ({ goal, selected, problems, onSeek, onSelect, onGrab, onKey, onDrop });
type RowProps = Omit<Props, "t"> & { time: (e: PointerEvent) => number };

const Rows = memo(function Rows({ goal, selected, problems, onSeek, onSelect, onGrab, onKey, onDrop, time }: RowProps) {
  const held = useRef<{ from: number; moved: boolean }>(null);
  const where = (v: number) => `${(v / goal.duration) * 100}%`;
  const people = [...goal.players].sort((a, b) => Number(b.key) - Number(a.key));
  const rows = [{ id: "ball", name: "Ball", side: "ball" }, ...people.map((p) => ({ id: p.id, name: nameOf(goal, p.id), side: p.role === "keeper" ? "keeper" : p.side }))];
  return rows.map(({ id, name, side }) => (
    <div key={id} className={`row ${side} ${id === selected ? "on" : ""}`}>
      <button onClick={() => onSelect(id)}>{name}</button>
      <div onPointerDown={(e) => { onSelect(id); onSeek(time(e)); }}>
        {id === "ball" && goal.ball.map((s, i) => <span key={i} className={`part ${s.type}`} style={{ left: where(s.from), width: where(s.to - s.from) }}>{s.type}</span>)}
        {problems.filter((p) => p.player === id).map((p, i) => <em key={i} style={{ left: where(p.t) }} title={p.message} />)}
        {keyTimes(goal, id).map((k, i) => (
          <i
            key={i}
            style={{ left: where(k) }}
            title={`${k.toFixed(2)}s`}
            onPointerDown={(e) => {
              e.stopPropagation();
              onSelect(id);
              onSeek(k);
              if (id !== selected) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              held.current = { from: k, moved: false };
            }}
            onPointerMove={(e) => {
              const h = held.current;
              if (!h) return;
              const to = time(e);
              if (!h.moved && Math.abs(to - h.from) < 0.03) return;
              if (!h.moved) onGrab();
              h.moved = true;
              onKey(h.from, to);
            }}
            onPointerUp={() => {
              if (held.current?.moved) onDrop();
              held.current = null;
            }}
          />
        ))}
      </div>
    </div>
  ));
});
