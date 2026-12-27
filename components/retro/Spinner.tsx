"use client";

import { useCallback, useEffect, useRef } from "react";
import type { Ball } from "@/lib/game/career";
import type { Outfit } from "@/lib/game/outfit";
import type { View } from "@/lib/three/locker";
import type { Metal } from "@/lib/three/trophy";

type Model = { draw: (width: number, height: number, dpr: number, turn: number, still?: boolean) => void; dispose: () => void };

/** A cup that turns slowly. Drag it to spin it. */
export function Trophy({ metal }: { metal: Metal }) {
  const make = useCallback(async (c: HTMLCanvasElement) => (await import("@/lib/three/trophy")).createTrophy(c, metal), [metal]);
  return <Spinner make={make} label={`A ${metal} cup`} />;
}

/** The player in their kit, or their ball up close. */
export function Dressing({ outfit, ball, view, label }: { outfit: Outfit; ball: Ball; view: View; label: string }) {
  const make = useCallback(async (c: HTMLCanvasElement) => (await import("@/lib/three/locker")).createLockerShow(c, outfit, ball, view), [outfit, ball, view]);
  return <Spinner make={make} label={label} calm={view !== "ball"} key={view === "ball" ? "ball" : "player"} />;
}

/** `calm` sways gently from side to side, so a face stays in view. Dragging turns it all the way round. */
function Spinner({ make, label, calm = false }: { make: (canvas: HTMLCanvasElement) => Promise<Model>; label: string; calm?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const spin = useRef(calm ? { turn: 0, speed: 0, drag: 0, held: false } : { turn: -0.5, speed: 9, drag: 0, held: false });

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
          const idle = still ? 0 : calm ? Math.cos(now / 1700) * 0.22 : 0.7;
          if (!s.held) {
            s.speed += (idle - s.speed) * Math.min(dt * 2.2, 1);
            s.turn += (still ? 0 : s.speed) * dt;
          }
          if (c.clientWidth) model.draw(c.clientWidth, c.clientHeight, Math.min(window.devicePixelRatio || 1, 2), s.turn, still);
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
  }, [make, calm]);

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
