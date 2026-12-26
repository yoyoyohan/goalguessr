"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { compileGoal } from "@/lib/engine/compile";
import { createRenderer } from "@/lib/engine/render";
import type { Goal } from "@/lib/goals/schema";

/** Pause at the end of the clip before it loops. */
const LOOP_PAUSE = 1;
const SPEEDS = [1, 0.5, 0.25];

export function GoalStage({ goal, names = false }: { goal: Goal; names?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const clock = useRef<HTMLOutputElement>(null);
  const time = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [reduced, setReduced] = useState(false);

  const compiled = useMemo(() => compileGoal(goal), [goal]);
  const draw = useMemo(() => createRenderer(compiled), [compiled]);

  const paint = useCallback(() => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    // Above 2x the extra pixels cost speed and cannot be seen.
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(c.clientWidth * dpr);
    const h = Math.round(c.clientHeight * dpr);
    if (c.width !== w || c.height !== h) [c.width, c.height] = [w, h];
    const t = Math.min(time.current, goal.duration);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(ctx, c.clientWidth, c.clientHeight, t, { names, reducedMotion: reduced });
    if (slider.current) slider.current.value = String(t);
    if (clock.current) clock.current.textContent = `${t.toFixed(2)}s`;
  }, [draw, goal.duration, names, reduced]);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      setReduced(query.matches);
      if (query.matches) setPlaying(false);
    };
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    time.current = 0;
    setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, [goal]);

  useEffect(() => {
    paint();
    document.fonts?.ready.then(paint);
    const observer = new ResizeObserver(paint);
    if (canvas.current) observer.observe(canvas.current);
    return () => observer.disconnect();
  }, [paint]);

  useEffect(() => {
    if (!playing) return;
    let id = 0;
    let last = performance.now();
    const tick = (now: number) => {
      // A long gap means the tab was hidden. Carry on from where we were.
      const dt = Math.min(Math.max(now - last, 0) / 1000, 0.1);
      last = now;
      time.current += dt * (time.current < goal.duration ? speed : 1);
      if (time.current > goal.duration + LOOP_PAUSE) time.current = 0;
      paint();
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, speed, paint, goal.duration]);

  const seek = (t: number) => {
    time.current = Math.min(Math.max(t, 0), goal.duration);
    paint();
  };

  return (
    <div className="stage">
      <canvas ref={canvas} role="img" aria-label="Top-down sketch of the goal. Dark round players attack, red square players defend, the ball is blue." />
      <div className="scrub">
        <input
          id="scrub"
          ref={slider}
          type="range"
          min={0}
          max={goal.duration}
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
          onClick={() => {
            if (!playing && time.current >= goal.duration) time.current = 0;
            setPlaying(!playing);
          }}
        >
          {playing ? "Pause" : "Play"}
        </button>
        <button
          onClick={() => {
            seek(0);
            setPlaying(true);
          }}
        >
          Replay
        </button>
        <div className="speeds" role="group" aria-label="Playback speed">
          {SPEEDS.map((s) => (
            <button key={s} aria-pressed={speed === s} onClick={() => setSpeed(s)}>
              {s}x
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
