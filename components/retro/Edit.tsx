"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { GAME_NAME } from "@/config/game";
import { compileGoal } from "@/lib/engine/compile";
import type { Kit } from "@/lib/game/career";
import { buildEdit, editAt } from "@/lib/game/edit";
import { playTune, tuneFor } from "@/lib/game/music";
import { points, type Round } from "@/lib/game/score";
import { playSong, songFor } from "@/lib/game/songs";
import { sound } from "@/lib/game/sound";
import type { Goal } from "@/lib/goals/schema";
import type { Scene3D } from "@/lib/three/scene";
import { Tape } from "./parts";

type Props = { goal: Goal; round: Round; turn: number; night: boolean; kit: Kit; onDone: () => void };

/** How long "GOAL!" fills the screen. The 3D picture loads behind it. */
const SPLASH = 950;

/**
 * The reward for a right answer: the goal again as a short highlight reel, cut to music.
 * Everything comes from the goal's data, so a new goal gets one without any extra work.
 */
export function Edit({ goal, round, turn, night, kit, onDone }: Props) {
  const big = round.misses === 0;
  const won = points(round);
  const compiled = useMemo(() => compileGoal(goal), [goal]);
  const song = useMemo(() => songFor(turn), [turn]);
  const tune = song ?? tuneFor(turn);
  const edit = useMemo(() => buildEdit({ strikeTime: goal.strikeTime, goalTime: compiled.goalTime, duration: goal.duration }, tune, big), [goal, compiled, tune, big]);
  const [rolling, setRolling] = useState(false);
  const picture = useRef<HTMLCanvasElement>(null);
  const count = useRef<HTMLElement>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    let gone = false;
    let frame = 0;
    let timer = 0;
    let hush = () => {};
    let scene: Scene3D | undefined;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const opened = performance.now();

    Promise.all([import("@/lib/three/scene"), import("@/lib/three/editcam")])
      .then(([{ createScene }, { createEditCamera }]) => {
        const c = picture.current;
        if (gone || !c) return;
        const s = (scene = createScene(c, null, compiled, night ? "night" : "day", kit));
        const shotFor = createEditCamera(compiled);
        let start = 0;
        let crashed = false;

        const paint = (seconds: number) => {
          if (!c.clientWidth) return;
          const { cut, t } = editAt(edit, seconds);
          const u = (seconds - cut.at) / (cut.end - cut.at);
          const shot = still ? undefined : shotFor(cut.camera, t, u, c.clientWidth / c.clientHeight);
          const glow = Math.min(Math.max((seconds - edit.drop) / 0.08, 0), 1) * Math.min(Math.max((edit.year - seconds) / edit.beat, 0), 1);
          s.draw(c.clientWidth, c.clientHeight, Math.min(window.devicePixelRatio || 1, 2), t, s.follow, { shot, follow: true, reducedMotion: still, seconds, glow });
          if (still) return;
          // A knock at the strike and a bigger one at the net, each dying away quickly.
          const knock = (at: number, size: number) => (seconds < at ? 0 : size * Math.exp(-(seconds - at) * 9));
          const shake = knock(edit.drop, 9) + knock(edit.land, 15);
          const punch = 1.03 + knock(edit.drop, 0.07) + knock(edit.land, 0.1) + (seconds > edit.name ? 0.02 : 0);
          c.style.transform = `translate(${(Math.sin(seconds * 71) * shake).toFixed(1)}px, ${(Math.cos(seconds * 83) * shake).toFixed(1)}px) scale(${punch.toFixed(3)})`;
        };
        const loop = (now: number) => {
          const seconds = (now - start) / 1000;
          if (seconds >= edit.length) return done.current();
          paint(Math.max(seconds, 0));
          if (!crashed && seconds >= edit.land) {
            crashed = true;
            sound.goal(big);
          }
          if (count.current) count.current.textContent = String(Math.min(won, Math.max(0, 1 + Math.floor((seconds - edit.points) / (edit.beat / 2)))));
          frame = requestAnimationFrame(loop);
        };
        paint(0);
        timer = window.setTimeout(() => {
          if (gone) return;
          start = performance.now();
          hush = song ? playSong(song.id, edit) : playTune(tuneFor(turn), edit);
          setRolling(true);
          frame = requestAnimationFrame(loop);
        }, Math.max(SPLASH - (performance.now() - opened), 0));
      })
      // No 3D on this device: "GOAL!" stays up a little longer, then the result.
      .catch(() => {
        timer = window.setTimeout(() => done.current(), 1600);
      });
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      hush();
      scene?.dispose();
    };
  }, [compiled, edit, song, turn, night, kit, big, won]);

  const at = (seconds: number) => ({ animationDelay: `${seconds}s` });
  return (
    <button className={`edit ${big ? "big" : ""} ${rolling ? "rolling" : ""}`} onClick={onDone} aria-label={`Goal by ${goal.scorer}. Tap to skip the replay`}>
      <canvas ref={picture} aria-hidden="true" />
      {rolling && (
        <span className="cutting" aria-hidden="true">
          <i className="bar-top" />
          <i className="bar-bottom" />
          <b className="brand">{GAME_NAME}</b>
          <i className="burst" style={at(edit.drop)} />
          <i className="ink one" style={at(edit.land)} />
          <i className="ink two" style={at(edit.land + 0.05)} />
          {big && <i className="ink three" style={at(edit.name)} />}
          <span className="credits">
            <strong className={goal.scorer.length > 14 ? "long" : ""} style={at(edit.name)}>
              {goal.scorer}
            </strong>
            <em style={at(edit.year)}>
              {goal.competition} {goal.year}
            </em>
            <span className="plus" style={at(edit.points)}>
              +<b ref={count}>0</b>
            </span>
          </span>
          {big && <Tape count={46} after={edit.name} />}
          <small className="skip-hint">Tap to skip</small>
        </span>
      )}
      <span className="splash" aria-hidden="true">
        <span className="sweep">
          <i />
          <i />
          <i />
          <i />
        </span>
        <span className="shout">GOAL!</span>
      </span>
    </button>
  );
}
