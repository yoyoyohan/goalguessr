"use client";

import { useEffect, useRef } from "react";
import { compileGoal } from "@/lib/engine/compile";
import type { Kit } from "@/lib/game/career";
import { DEMO } from "@/lib/three/demo";

/** A full stadium behind the title. The player's own figure takes a penalty over and over while the camera drifts. */
export function HomeScene({ night, kit }: { night: boolean; kit: Kit }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let gone = false;
    let stop = () => {};
    import("@/lib/three/scene")
      .then(({ createScene }) => {
        const c = canvas.current;
        if (gone || !c) return;
        const scene = createScene(c, null, compileGoal(DEMO), night ? "night" : "day", { ...kit, own: { id: "taker", outfit: kit.outfit } });
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const lean = { x: 0, y: 0, tx: 0, ty: 0 };
        const start = performance.now();
        let id = 0;

        const paint = (now: number) => {
          if (!c.clientWidth) return;
          const s = still ? 1.2 : (now - start) / 1000;
          const t = s % (DEMO.duration + 0.6);
          lean.x += (lean.tx - lean.x) * 0.05;
          lean.y += (lean.ty - lean.y) * 0.05;
          const tall = c.clientHeight > c.clientWidth;
          // Low behind the taker, drifting from side to side. A tall screen looks up more, so the action sits under the title.
          const drift = still ? 0 : Math.sin(s * 0.16) * 2.4;
          const eye: [number, number, number] = tall ? [31.4 + drift * 0.5 + lean.x * 1.6, 4 - lean.y, 27] : [26 + drift + lean.x * 2.2, 3 - lean.y, 27];
          const look: [number, number, number] = tall ? [29.9, 0.9, 0] : [26.2, 4.4, 0];
          scene.draw(c.clientWidth, c.clientHeight, Math.min(window.devicePixelRatio || 1, 2), Math.min(t, DEMO.duration), { turn: 0, tilt: 0.4 }, {
            shot: { eye, look, lens: tall ? 44 : 35 },
            reducedMotion: still,
            seconds: s,
          });
        };
        const loop = (now: number) => {
          paint(now);
          id = requestAnimationFrame(loop);
        };
        const point = (e: PointerEvent) => {
          lean.tx = (e.clientX / window.innerWidth) * 2 - 1;
          lean.ty = (e.clientY / window.innerHeight) * 2 - 1;
        };
        const resize = new ResizeObserver(() => paint(performance.now()));
        resize.observe(c);
        if (!still) {
          window.addEventListener("pointermove", point);
          id = requestAnimationFrame(loop);
        }
        stop = () => {
          cancelAnimationFrame(id);
          resize.disconnect();
          window.removeEventListener("pointermove", point);
          scene.dispose();
        };
      })
      // Without 3D the painted background behind it is enough.
      .catch(() => {});
    return () => {
      gone = true;
      stop();
    };
  }, [night, kit]);

  return <canvas key={night ? "night" : "day"} ref={canvas} className="ground" aria-hidden="true" />;
}
