import { useEffect, useRef, useState } from "react";
import type { CompiledGoal } from "@/lib/engine/compile";
import type { Scene3D } from "@/lib/three/scene";

/** How the players will see it. It catches up a moment after each change. */
export function View3D({ goal, t }: { goal: CompiledGoal; t: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Scene3D>(null);
  const [ready, setReady] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let gone = false;
    const id = setTimeout(
      () =>
        import("@/lib/three/scene")
          .then(({ createScene }) => {
            if (gone || !canvas.current || !labels.current) return;
            scene.current?.dispose();
            scene.current = createScene(canvas.current, labels.current, goal);
            setReady((n) => n + 1);
          })
          .catch(() => !gone && setFailed(true)),
      scene.current ? 500 : 0,
    );
    return () => {
      gone = true;
      clearTimeout(id);
    };
  }, [goal]);
  useEffect(() => () => { scene.current?.dispose(); scene.current = null; }, []);

  useEffect(() => {
    const c = canvas.current;
    if (c?.clientWidth && scene.current) scene.current.draw(c.clientWidth, c.clientHeight, Math.min(devicePixelRatio, 2), t, scene.current.follow, { follow: true });
  }, [t, ready]);

  return (
    <div className="view3d">
      <canvas ref={canvas} role="img" aria-label="The goal in 3D" />
      <canvas ref={labels} hidden />
      {failed && <p>This browser cannot show 3D.</p>}
    </div>
  );
}
