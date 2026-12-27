"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { compileGoal } from "@/lib/engine/compile";
import { createRenderer } from "@/lib/engine/render";
import type { Goal } from "@/lib/goals/schema";
import type { Angle, Kit3D, Look, Scene3D } from "@/lib/three/scene";

/** Pause at the end of the clip before it loops. */
const LOOP_PAUSE = 1;
const SPEEDS = [1, 0.5, 0.25];
const VIEWS = { follow: "Follow", side: "Side", above: "Above", behind: "Behind the goal", sketch: "Flat sketch" } as const;
type View = keyof typeof VIEWS;
/** The camera button in the game goes round these. */
const CAMERAS: View[] = ["follow", "side", "behind", "above"];

type Props = {
  goal: Goal;
  names?: boolean;
  /** Only replay, pause and half speed, for the game itself. */
  simple?: boolean;
  /** Play just this part of the clip, in seconds. */
  from?: number;
  until?: number;
  /** Notebook paper, or a stadium by day or night. */
  look?: Look;
  /** Called as the scorer hits the ball. */
  onStrike?: () => void;
  /** How fast it plays to begin with. */
  pace?: number;
  /** Plays once without any buttons, and holds the last picture. */
  bare?: boolean;
  /** Told the time in the clip as it plays. */
  onTime?: (t: number) => void;
  /** The player's own ball and line. */
  kit?: Kit3D;
};

export function GoalStage({ goal, names = false, simple = false, from = 0, until = goal.duration, look = "paper", onStrike, pace = 1, bare = false, onTime, kit }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const canvas3d = useRef<HTMLCanvasElement>(null);
  const labels = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Scene3D>(null);
  const angle = useRef<Angle>({ turn: 0, tilt: 0.56 });
  const drag = useRef<{ x: number; y: number }>(null);
  const slider = useRef<HTMLInputElement>(null);
  const clock = useRef<HTMLOutputElement>(null);
  const time = useRef(from);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(pace);
  const [reduced, setReduced] = useState(false);
  const [view, setView] = useState<View>("follow");
  const [ready, setReady] = useState(false);
  const flat = view === "sketch";
  const strike = useRef(onStrike);
  const heard = useRef(onTime);
  useEffect(() => {
    strike.current = onStrike;
    heard.current = onTime;
  });

  const compiled = useMemo(() => compileGoal(goal), [goal]);
  const draw = useMemo(() => createRenderer(compiled), [compiled]);

  const paint = useCallback(() => {
    const c = flat ? canvas.current : canvas3d.current;
    if (!c || !c.clientWidth) return;
    // Above 2x the extra pixels cost speed and cannot be seen.
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const t = Math.min(time.current, until);
    const options = { names, reducedMotion: reduced, follow: view === "follow" };
    if (flat) {
      const ctx = c.getContext("2d");
      if (!ctx) return;
      const w = Math.round(c.clientWidth * dpr);
      const h = Math.round(c.clientHeight * dpr);
      if (c.width !== w || c.height !== h) [c.width, c.height] = [w, h];
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(ctx, c.clientWidth, c.clientHeight, t, options);
    } else scene.current?.draw(c.clientWidth, c.clientHeight, dpr, t, angle.current, options);
    if (slider.current) slider.current.value = String(t);
    if (clock.current) clock.current.textContent = `${t.toFixed(2)}s`;
  }, [draw, flat, until, names, reduced, view]);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      setReduced(query.matches);
      if (query.matches && !bare) setPlaying(false);
    };
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, [bare]);

  useEffect(() => {
    time.current = from;
    setPlaying(bare || !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, [goal, from, until, bare]);

  // The 3D code is only fetched when it is needed.
  useEffect(() => {
    let gone = false;
    import("@/lib/three/scene")
      .then(({ createScene }) => {
        if (gone || !canvas3d.current || !labels.current) return;
        scene.current = createScene(canvas3d.current, labels.current, compiled, look, kit);
        angle.current = { ...scene.current.follow };
        setView((v) => (v === "sketch" ? v : "follow"));
        setReady(true);
      })
      // A few old browsers have no 3D. They get the flat sketch.
      .catch(() => !gone && setView("sketch"));
    return () => {
      gone = true;
      scene.current?.dispose();
      scene.current = null;
      setReady(false);
    };
  }, [compiled, look, kit]);

  useEffect(() => {
    paint();
    document.fonts?.ready.then(paint);
    const observer = new ResizeObserver(paint);
    for (const c of [canvas.current, canvas3d.current]) if (c) observer.observe(c);
    return () => observer.disconnect();
  }, [paint, ready]);

  useEffect(() => {
    if (!playing) return;
    let id = 0;
    let last = performance.now();
    const tick = (now: number) => {
      // A long gap means the tab was hidden. Carry on from where we were.
      const dt = Math.min(Math.max(now - last, 0) / 1000, 0.1);
      last = now;
      const before = time.current;
      time.current += dt * (time.current < until ? speed : 1);
      if (before < goal.strikeTime && time.current >= goal.strikeTime) strike.current?.();
      heard.current?.(Math.min(time.current, until));
      if (bare && time.current >= until) {
        time.current = until;
        paint();
        return setPlaying(false);
      }
      if (time.current > until + LOOP_PAUSE) time.current = from;
      paint();
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, speed, paint, from, until, goal, bare]);

  const seek = (t: number) => {
    time.current = Math.min(Math.max(t, 0), until);
    paint();
  };

  const choose = async (next: View) => {
    setView(next);
    if (next === "sketch") return;
    const { ANGLES } = await import("@/lib/three/scene");
    const from = { ...angle.current };
    const to = next === "follow" ? scene.current?.follow : ANGLES[next];
    if (!to) return;
    const start = performance.now();
    const move = (now: number) => {
      const u = reduced ? 1 : Math.min(Math.max((now - start) / 450, 0), 1);
      const k = u * u * (3 - 2 * u);
      angle.current = { turn: from.turn + (to.turn - from.turn) * k, tilt: from.tilt + (to.tilt - from.tilt) * k };
      paint();
      if (u < 1) requestAnimationFrame(move);
    };
    requestAnimationFrame(move);
  };

  const toggle = () => {
    if (!playing && time.current >= until) time.current = from;
    setPlaying(!playing);
  };
  const replay = () => {
    seek(from);
    setPlaying(true);
  };

  return (
    <div className="stage">
      <div className="picture">
        <canvas
          ref={canvas3d}
          hidden={flat}
          role="img"
          aria-label="3D sketch of the goal. Dark figures attack, red figures with a white band defend."
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            const a = angle.current;
            angle.current = {
              turn: a.turn - (e.clientX - drag.current.x) * 0.008,
              tilt: Math.min(Math.max(a.tilt + (e.clientY - drag.current.y) * 0.006, 0.12), 1.5),
            };
            drag.current = { x: e.clientX, y: e.clientY };
            paint();
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        />
        <canvas ref={labels} className="labels" hidden={flat} aria-hidden="true" />
        <canvas
          ref={canvas}
          hidden={!flat}
          role="img"
          aria-label="Top-down sketch of the goal. Dark round players attack, red square players defend, the ball is blue."
        />
      </div>
      {bare ? null : simple ? (
        <div className="controls">
          <button className="main" onClick={toggle}>
            {playing ? "Pause" : "Play"}
          </button>
          <button onClick={replay}>Replay</button>
          <button aria-pressed={speed === 0.5} onClick={() => setSpeed(speed === 0.5 ? 1 : 0.5)}>
            Slow-mo
          </button>
          {!flat && <button onClick={() => choose(CAMERAS[(CAMERAS.indexOf(view) + 1) % CAMERAS.length])} aria-label={`Change camera. Now: ${VIEWS[view]}`}>Camera</button>}
        </div>
      ) : (
        <>
          <div className="views" role="group" aria-label="View">
            {(Object.keys(VIEWS) as View[]).map((v) => (
              <button key={v} aria-pressed={view === v} onClick={() => choose(v)}>
                {VIEWS[v]}
              </button>
            ))}
          </div>
          <div className="scrub">
            <input
              id="scrub"
              ref={slider}
              type="range"
              min={0}
              max={until}
              step={0.01}
              defaultValue={0}
              aria-label="Time in the clip"
              onInput={(e) => {
                setPlaying(false);
                seek(Number(e.currentTarget.value));
              }}
            />
            <output ref={clock}>0.00s</output>
          </div>
          <div className="controls">
            <button
              className="main"
              onClick={toggle}
            >
              {playing ? "Pause" : "Play"}
            </button>
            <button onClick={replay}>Replay</button>
            <div className="speeds" role="group" aria-label="Playback speed">
              {SPEEDS.map((s) => (
                <button key={s} aria-pressed={speed === s} onClick={() => setSpeed(s)}>
                  {s}x
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
