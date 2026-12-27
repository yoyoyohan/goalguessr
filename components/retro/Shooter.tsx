"use client";

import { type PointerEvent, useCallback, useEffect, useRef, useState } from "react";
import { compileGoal } from "@/lib/engine/compile";
import type { Kit } from "@/lib/game/career";
import { type Aim, type Dot, type Outcome, penaltyClip, readSwipe, RUN_UP, type Shot, SHOT_LENGTH, shooterView, takeShot } from "@/lib/game/shootout";
import { sound } from "@/lib/game/sound";
import type { Scene3D } from "@/lib/three/scene";

const SAY: Record<Outcome, string> = { goal: "Goal!", saved: "Saved!", over: "Over the bar", wide: "Wide", post: "Off the woodwork" };
type Props = { night: boolean; kit: Kit; onGoal: () => void; onDone: () => void };

/** A penalty with the player's own figure and ball. Swipe towards the goal to shoot. */
export function Shooter({ night, kit, onGoal, onDone }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const line = useRef<SVGPolylineElement>(null);
  const dots = useRef<Dot[]>([]);
  const next = useRef<HTMLButtonElement>(null);
  const [shot, setShot] = useState<Shot>();
  const [told, setTold] = useState(false);
  const [flat, setFlat] = useState(false);
  /** For keyboards: a mark on the goal, moved with the arrow keys. */
  const [mark, setMark] = useState<{ x: number; y: number }>();
  const scored = useRef(onGoal);
  useEffect(() => {
    scored.current = onGoal;
  });

  const finish = useCallback((s: Shot) => {
    setTold(true);
    if (s.outcome === "goal") {
      sound.right();
      scored.current();
    } else sound.miss();
  }, []);

  useEffect(() => {
    let gone = false;
    let id = 0;
    let scene: Scene3D | undefined;
    let watch: ResizeObserver | undefined;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const clip = penaltyClip(shot);
    const land = clip.ball[1].to;
    import("@/lib/three/scene")
      .then(({ createScene }) => {
        const c = canvas.current;
        if (gone || !c) return;
        scene = createScene(c, null, compileGoal(clip), night ? "night" : "day", { ...kit, own: { id: "taker", outfit: kit.outfit } });
        let last = performance.now();
        let t = shot && still ? land + 0.3 : 0;
        let [kicked, landed] = [false, false];
        const paint = (seconds: number) => {
          if (!c.clientWidth) return;
          scene?.draw(c.clientWidth, c.clientHeight, Math.min(window.devicePixelRatio || 1, 2), t, { turn: 0, tilt: 0.4 }, { shot: shooterView(c.clientWidth / c.clientHeight), reducedMotion: still, seconds });
        };
        const loop = (now: number) => {
          if (shot) t = Math.min(t + Math.min((now - last) / 1000, 0.1), SHOT_LENGTH);
          last = now;
          if (shot && !kicked && t >= RUN_UP) {
            kicked = true;
            sound.kick();
          }
          paint(now / 1000);
          if (shot && !landed && t >= land) {
            landed = true;
            finish(shot);
          }
          if (!still || (shot && !landed)) id = requestAnimationFrame(loop);
        };
        watch = new ResizeObserver(() => paint(performance.now() / 1000));
        watch.observe(c);
        id = requestAnimationFrame(loop);
      })
      // No 3D here: the result still counts, it just can't be seen.
      .catch(() => {
        if (gone) return;
        setFlat(true);
        if (shot) finish(shot);
      });
    return () => {
      gone = true;
      cancelAnimationFrame(id);
      watch?.disconnect();
      scene?.dispose();
    };
  }, [shot, night, kit, finish]);

  useEffect(() => {
    if (told) next.current?.focus({ preventScroll: true });
  }, [told]);

  const shoot = (aim: Aim) => {
    if (!shot) setShot(takeShot(aim));
  };
  const dot = (e: PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    dots.current.push({ x: e.clientX - box.left, y: e.clientY - box.top, t: e.timeStamp });
    line.current?.setAttribute("points", dots.current.map((d) => `${d.x},${d.y}`).join(" "));
  };
  const lift = (e: PointerEvent) => {
    if (shot || !dots.current.length) return;
    dot(e);
    const box = e.currentTarget.getBoundingClientRect();
    // Only the last part of a long, slow drag says how hard it was hit.
    const end = dots.current[dots.current.length - 1].t;
    const recent = dots.current.filter((d) => end - d.t < 450);
    dots.current = [];
    shoot(readSwipe(recent, box.width, box.height));
  };

  return (
    <section className="shooter" aria-label="Take a penalty">
      <div
        className="spot"
        tabIndex={shot ? -1 : 0}
        role="button"
        aria-label="Swipe towards the goal to shoot. With a keyboard, aim with the arrow keys and press Enter."
        onPointerDown={(e) => {
          if (shot) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          dots.current = [];
          dot(e);
        }}
        onPointerMove={(e) => dots.current.length && dot(e)}
        onPointerUp={lift}
        onPointerCancel={() => {
          dots.current = [];
          line.current?.setAttribute("points", "");
        }}
        onKeyDown={(e) => {
          if (shot) return;
          const c = e.currentTarget;
          const [w, h] = [c.clientWidth, c.clientHeight];
          const at = mark ?? { x: w / 2, y: h / 2 };
          const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
          if (move) setMark({ x: at.x + move[0] * w * 0.025, y: at.y + move[1] * h * 0.02 });
          else if (e.key === "Enter" || e.key === " ") {
            setMark(undefined);
            shoot({ ...readSwipe([{ ...at, t: 0 }], w, h), pace: 0.7 });
          } else return;
          e.preventDefault();
        }}
      >
        <canvas ref={canvas} aria-hidden="true" />
        <svg aria-hidden="true">
          {!shot && <polyline ref={line} />}
          {mark && !shot && <circle cx={mark.x} cy={mark.y} r="11" />}
        </svg>
      </div>
      <div className="call" role="status">
        {told && shot ? (
          <>
            <h2>{SAY[shot.outcome]}</h2>
            {shot.outcome === "goal" && <p>+1 for your rank</p>}
          </>
        ) : shot ? (
          flat && <p>Shooting</p>
        ) : (
          <>
            <h2>Your turn</h2>
            <p>Swipe at the goal. Faster is harder, and a curved swipe bends it.</p>
          </>
        )}
      </div>
      <div className="pass">
        {told ? (
          <button className="kick" ref={next} onClick={onDone}>
            Carry on
          </button>
        ) : (
          !shot && (
            <button className="ghost" onClick={onDone}>
              Skip the shot
            </button>
          )
        )}
      </div>
    </section>
  );
}
