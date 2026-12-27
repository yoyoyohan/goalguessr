"use client";

import { useCallback, useEffect, useRef } from "react";
import type { Ball } from "@/lib/game/career";
import type { Metal } from "@/lib/three/trophy";

type Model = { draw: (width: number, height: number, dpr: number, turn: number) => void; dispose: () => void };

/** A cup that turns slowly. Drag it to spin it. */
export function Trophy({ metal }: { metal: Metal }) {
  const make = useCallback(async (c: HTMLCanvasElement) => (await import("@/lib/three/trophy")).createTrophy(c, metal), [metal]);
  return <Spinner make={make} label={`A ${metal} cup`} />;
}

export function BigBall({ ball }: { ball: Ball }) {
  const make = useCallback(async (c: HTMLCanvasElement) => (await import("@/lib/three/ballshow")).createBallShow(c, ball), [ball]);
  return <Spinner make={make} label={`${ball.name} ball`} />;
}

function Spinner({ make, label }: { make: (canvas: HTMLCanvasElement) => Promise<Model>; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const spin = useRef({ turn: -0.5, speed: 9, drag: 0, held: false });

  useEffect(() => {
    let gone = false;
    let stop = () => {};
    if (!canvas.current) return;
    make(canvas.current)
      .then((model) => {
        const c = canvas.current;
        if (gone || !c) return model.dispose();
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const s = spin.current;
        let last = performance.now();
        let id = 0;
        const loop = (now: number) => {
          const dt = Math.min((now - last) / 1000, 0.1);
          last = now;
          const idle = still ? 0 : 0.7;
          if (!s.held) {
            s.speed += (idle - s.speed) * Math.min(dt * 2.2, 1);
            s.turn += (still ? 0 : s.speed) * dt;
          }
          if (c.clientWidth) model.draw(c.clientWidth, c.clientHeight, Math.min(window.devicePixelRatio || 1, 2), s.turn);
          id = requestAnimationFrame(loop);
        };
        id = requestAnimationFrame(loop);
        stop = () => {
          cancelAnimationFrame(id);
          model.dispose();
        };
      })
      .catch(() => {});
    return () => {
      gone = true;
      stop();
    };
  }, [make]);

  return (
    <canvas
      ref={canvas}
      className="trophy"
      role="img"
      aria-label={label}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        Object.assign(spin.current, { held: true, drag: e.clientX });
      }}
      onPointerMove={(e) => {
        const s = spin.current;
        if (!s.held) return;
        s.turn += (e.clientX - s.drag) * 0.012;
        s.speed = (e.clientX - s.drag) * 0.5;
        s.drag = e.clientX;
      }}
      onPointerUp={() => (spin.current.held = false)}
      onPointerCancel={() => (spin.current.held = false)}
    />
  );
}
