"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { checkGoal, type Problem } from "@/lib/engine/checks";
import { compileGoal } from "@/lib/engine/compile";
import * as edit from "@/lib/editor/edit";
import { formatGoal } from "@/lib/goals/format";
import { goalSchema, type Face, type Goal, type PlayerEvent } from "@/lib/goals/schema";
import { Pitch } from "./Pitch";
import { Timeline } from "./Timeline";
import { type Film, Video } from "./Video";
import { View3D } from "./View3D";

const SPEEDS = [0.25, 0.5, 1];
const MOVES: PlayerEvent["type"][] = ["lunge", "slide", "fall", "jump", "turn", "feint", "dive", "bicycle", "arms-wide", "arms-up", "fist", "hug", "shirt", "knee-slide", "lie-back", "backflip"];
const FRAME = 0.04;

type History = { past: Goal[]; now: Goal; future: Goal[] };

const draftKey = (id: string) => `goal-editor-${id}`;
function readDraft(id: string): Goal | undefined {
  try {
    const saved = goalSchema.safeParse(JSON.parse(localStorage.getItem(draftKey(id)) ?? "null"));
    return saved.success ? saved.data : undefined;
  } catch {
    return undefined;
  }
}
function writeDraft(id: string, goal: Goal | null) {
  try {
    if (goal) localStorage.setItem(draftKey(id), JSON.stringify(goal));
    else localStorage.removeItem(draftKey(id));
  } catch {
    // Storage is blocked. Saving to the project or copying still works.
  }
}

/** `onSave` writes the goal file on your own computer. Without it, changes are copied out by hand. */
export function Editor({ goals, onSave, youtube }: { goals: Goal[]; onSave?: (goal: Goal) => Promise<void>; youtube: boolean }) {
  const [saved, setSaved] = useState(goals);
  const [id, setId] = useState(goals[0].id);
  const stored = saved.find((g) => g.id === id)!;
  return (
    <Desk
      key={id}
      goals={saved}
      stored={stored}
      youtube={youtube}
      onChoose={setId}
      onSave={onSave && (async (g) => { await onSave(g); setSaved((all) => all.map((q) => (q.id === g.id ? g : q))); })}
    />
  );
}

type DeskProps = { goals: Goal[]; stored: Goal; youtube: boolean; onChoose: (id: string) => void; onSave?: (g: Goal) => Promise<void> };

function Desk({ goals, stored, youtube, onChoose, onSave }: DeskProps) {
  const [history, setHistory] = useState<History>({ past: [], now: stored, future: [] });
  const goal = history.now;
  const [t, setT] = useState(0);
  const clock = useRef(0);
  const [selected, setSelected] = useState("scorer");
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(0.5);
  const [gentle, setGentle] = useState(true);
  const [touching, setTouching] = useState(false);
  const [copied, setCopied] = useState<{ x: number; y: number }>();
  const [note, setNote] = useState("");
  const [panel, setPanel] = useState<"" | "verify" | "json">("");
  const film = useRef<Film>(null);
  const start = useRef<Goal>(null);

  // Pick up unsaved work from last time.
  useEffect(() => {
    const draft = readDraft(stored.id);
    if (draft && JSON.stringify(draft) !== JSON.stringify(stored)) {
      setHistory({ past: [stored], now: draft, future: [] });
      setNote("Your unsaved changes from last time are back.");
    }
    // Only when the goal is opened.
  }, []);

  const compiled = useMemo(() => compileGoal(goal), [goal]);
  const [problems, setProblems] = useState<Problem[]>([]);
  useEffect(() => {
    const wait = setTimeout(() => setProblems(checkGoal(goal)), 200);
    return () => clearTimeout(wait);
  }, [goal]);
  const changed = goal !== stored && JSON.stringify(goal) !== JSON.stringify(stored);
  useEffect(() => {
    if (history.past.length || history.future.length) writeDraft(stored.id, changed ? goal : null);
  }, [changed, goal, history, stored.id]);

  const commit = useCallback((next: Goal) => {
    setHistory((h) => (next === h.now ? h : { past: [...h.past.slice(-199), h.now], now: next, future: [] }));
    setNote("");
  }, []);
  const undo = () => setHistory((h) => (h.past.length ? { past: h.past.slice(0, -1), now: h.past[h.past.length - 1], future: [h.now, ...h.future] } : h));
  const redo = () => setHistory((h) => (h.future.length ? { past: [...h.past, h.now], now: h.future[0], future: h.future.slice(1) } : h));

  // A whole drag is one step to undo. It always works from where the drag began.
  const live = useRef(goal);
  live.current = goal;
  const grab = useCallback(() => {
    start.current = live.current;
    setPlaying(false);
  }, []);
  const preview = (next: Goal) => setHistory((h) => ({ ...h, now: next }));
  const drop = useCallback(() => {
    const from = start.current;
    start.current = null;
    if (from) setHistory((h) => (h.now === from ? h : { past: [...h.past.slice(-199), from], now: h.now, future: [] }));
  }, []);

  const offset = goal.referenceStart ?? 0;
  const seek = useCallback(
    (to: number) => {
      const at = Math.min(Math.max(to, 0), goal.duration);
      clock.current = at;
      setT(at);
      setPlaying(false);
      film.current?.seek(offset + at);
    },
    [goal.duration, offset],
  );

  useEffect(() => {
    if (!playing) return;
    if (clock.current >= goal.duration - 0.02) clock.current = 0;
    const f = film.current;
    f?.seek(offset + clock.current);
    f?.play(speed);
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const own = clock.current + (Math.min(now - last, 100) / 1000) * speed;
      last = now;
      // The video leads while it runs, so the two cannot drift apart.
      const video = f?.running() ? f.now() : undefined;
      const shown = video === undefined ? own : video - offset;
      clock.current = Math.abs(shown - own) > 0.12 ? shown : own + (shown - own) * 0.1;
      if (clock.current >= goal.duration) {
        clock.current = goal.duration;
        setPlaying(false);
      }
      setT(Math.max(0, clock.current));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      f?.pause();
    };
  }, [playing, speed, goal.duration, offset]);

  const keys = edit.keyTimes(goal, selected);
  const key = keys.find((k) => Math.abs(k - t) <= edit.SNAP / 2);
  const point = key === undefined ? undefined : edit.pointAt(goal, selected, key);
  const person = goal.players.find((p) => p.id === selected);
  const part = edit.segmentAt(goal, t);
  const height = compiled.ball(t).z;
  const jump = (way: 1 | -1) => {
    const to = way > 0 ? keys.find((k) => k > t + 0.015) : keys.findLast((k) => k < t - 0.015);
    if (to !== undefined) seek(to);
  };
  const place = (from: Goal, who: string, x: number, y: number) => (who === "ball" ? edit.moveBall(from, t, x, y, gentle) : edit.movePlayer(from, who, t, x, y, gentle));
  const remove = () => {
    if (key !== undefined) commit(edit.deleteKey(goal, selected, key));
  };
  const paste = () => {
    if (copied) commit(selected === "ball" ? edit.moveBall(goal, t, copied.x, copied.y) : edit.movePlayer(goal, selected, t, copied.x, copied.y));
  };
  const copyPoint = () => {
    const p = selected === "ball" ? compiled.ball(t) : compiled.players.find((q) => q.data.id === selected)!.position(t);
    setCopied({ x: p.x, y: p.y });
  };

  const shortcuts = useRef<(e: KeyboardEvent) => void>(() => undefined);
  shortcuts.current = (e) => {
    if ((e.target as Element).matches("input:not([type=checkbox]), select, textarea")) return;
    const mod = e.metaKey || e.ctrlKey;
    const step = e.shiftKey ? 0.2 : FRAME;
    const act: Record<string, () => void> = mod
      ? { z: e.shiftKey ? redo : undo, y: redo }
      : { " ": () => setPlaying(!playing), arrowleft: () => seek(t - step), arrowright: () => seek(t + step), delete: remove, backspace: remove, escape: () => { setTouching(false); setPanel(""); } };
    const run = act[e.key.toLowerCase()];
    if (!run) return;
    e.preventDefault();
    run();
  };
  useEffect(() => {
    const run = (e: KeyboardEvent) => shortcuts.current(e);
    window.addEventListener("keydown", run);
    return () => window.removeEventListener("keydown", run);
  }, []);

  const save = async () => {
    if (!onSave) return setPanel("json");
    try {
      await onSave(goal);
      writeDraft(goal.id, null);
      setNote("Saved to the project.");
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Saving did not work.");
    }
  };
  const bring = (text: string) => {
    try {
      const next = goalSchema.safeParse(JSON.parse(text));
      if (!next.success) return `This is not a goal file: ${next.error.issues[0].path.join(".")} ${next.error.issues[0].message}`;
      if (next.data.id !== goal.id) return `This file is for ${next.data.id}. Open that goal first.`;
      commit(next.data);
      setPanel("");
    } catch {
      return "This text is not complete. Copy the whole file and try again.";
    }
  };

  return (
    <div className="ed">
      <header>
        <h1>Goal editor</h1>
        <select id="goal" aria-label="Goal" value={goal.id} onChange={(e) => onChoose(e.target.value)}>
          {goals.map((g) => (
            <option key={g.id} value={g.id}>
              {g.scorer}, {g.year}
              {g.status === "verified" ? " (verified)" : ""}
            </option>
          ))}
        </select>
        <span className={`status ${goal.status}`}>{goal.status === "verified" ? "Verified" : "Draft"}</span>
        <button onClick={undo} disabled={!history.past.length}>Undo</button>
        <button onClick={redo} disabled={!history.future.length}>Redo</button>
        <p role="status">{note || (changed ? "You have unsaved changes." : "")}</p>
        <button onClick={() => setPanel("json")}>Import or copy</button>
        {onSave && <button onClick={save} disabled={!changed}>Save</button>}
        {goal.status === "verified" ? (
          <button onClick={() => commit(edit.unverify(goal))}>Back to draft</button>
        ) : (
          <button className="go" onClick={() => setPanel("verify")}>Mark verified</button>
        )}
      </header>

      <aside className="people">
        <h2>Players</h2>
        <ul>
          {[{ id: "ball", side: "ball", role: undefined }, ...goal.players].map((p) => (
            <li key={p.id}>
              <button aria-pressed={p.id === selected} onClick={() => setSelected(p.id)} className={p.role === "keeper" ? "keeper" : p.side}>
                {edit.nameOf(goal, p.id)}
                {problems.some((q) => q.player === p.id) && <b title="Has a movement problem">!</b>}
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <main>
        <Pitch
          goal={compiled}
          t={t}
          selected={selected}
          problems={problems}
          touching={touching}
          playing={playing}
          onSelect={setSelected}
          onGrab={grab}
          onDrag={(who, x, y) => start.current && preview(place(start.current, who, x, y))}
          onFace={(who, degrees) => start.current && preview(edit.putFace(start.current, who, t, degrees))}
          onDrop={drop}
          onSeek={seek}
          onTouch={(x, y) => {
            const next = edit.putTouch(goal, t, x, y);
            if (next === goal) return setNote("Touches only go inside a dribble. Move to a moment when a player is running with the ball.");
            commit(next);
            setSelected("ball");
          }}
        />
        <div className="tools">
          <button className="go" onClick={() => setPlaying(!playing)}>{playing ? "Pause" : "Play"}</button>
          <span className="group" role="group" aria-label="Speed">
            {SPEEDS.map((s) => (
              <button key={s} aria-pressed={speed === s} onClick={() => setSpeed(s)}>{s}x</button>
            ))}
          </span>
          <span className="group">
            <button onClick={() => jump(-1)}>Previous point</button>
            <button onClick={() => jump(1)}>Next point</button>
          </span>
          <button onClick={copyPoint}>Copy spot</button>
          <button onClick={paste} disabled={!copied}>Paste here</button>
          <button onClick={remove} disabled={key === undefined || keys.length < 2}>Delete point</button>
          {selected !== "ball" && <button aria-pressed={Boolean(point?.sharp)} disabled={!point} onClick={() => key !== undefined && commit(edit.toggleSharp(goal, selected, key))}>Sharp turn</button>}
          <button aria-pressed={touching} onClick={() => { setTouching(!touching); setPlaying(false); }}>Add touches</button>
          <label>
            <input id="gentle" type="checkbox" checked={gentle} onChange={(e) => setGentle(e.target.checked)} />
            Bring nearby points along
          </label>
        </div>
      </main>

      <aside className="side">
        <Video goal={goal} youtube={youtube} film={film} onLine={(now) => { commit(edit.setReferenceStart(goal, now - t)); setNote("The video and the sketch are lined up."); }} />
        <View3D goal={compiled} t={t} />
        <section>
          <h2>{problems.length ? `${problems.length} movement ${problems.length === 1 ? "problem" : "problems"}` : "Movement checks pass"}</h2>
          <ul className="problems">
            {problems.slice(0, 30).map((p, i) => (
              <li key={i}>
                <button onClick={() => { seek(p.t); if (p.player === "ball" || goal.players.some((q) => q.id === p.player)) setSelected(p.player); }}>
                  <b>{p.t.toFixed(2)}s</b> {edit.nameOf(goal, p.player)}: {p.message}
                </button>
              </li>
            ))}
          </ul>
        </section>
        {person ? (
          <section>
            <h2>{edit.nameOf(goal, person.id)}</h2>
            <label className="field">
              Name
              <input id="label" defaultValue={person.label} key={person.id + person.label} onBlur={(e) => e.target.value !== person.label && commit(edit.rename(goal, person.id, e.target.value))} />
            </label>
            <Facing faces={person.faces ?? []} now={edit.faceAt(goal, person.id, t)} onSeek={seek}
              onBall={() => commit(edit.putFace(goal, person.id, t, "ball"))}
              onTime={(i, from, to) => commit(edit.timeFace(goal, person.id, i, from, to))}
              onRemove={(i) => commit(edit.removeFace(goal, person.id, i))} />
            <Moves person={person.events ?? []} t={t} onSeek={seek} onChange={(i, e) => commit(edit.putEvent(goal, person.id, i, e))} />
          </section>
        ) : (
          <section>
            <h2>Ball</h2>
            <label className="field">
              Height now, in meters
              <Num id="height" value={height} step={0.1} disabled={goal.ball[part].type === "dribble" && !goal.ball[part].track} onChange={(z) => commit(edit.setBallHeight(goal, t, z, gentle))} />
            </label>
            <h3>Parts of the move</h3>
            <ol className="parts">
              {goal.ball.map((s, i) => (
                <li key={i} className={i === part ? "on" : ""}>
                  <button onClick={() => seek(s.from)}>{s.type}</button>
                  ends at
                  <Num id={`end-${i}`} value={s.to} step={0.02} onChange={(v) => commit(edit.moveBoundary(goal, i + 1, v))} />
                </li>
              ))}
            </ol>
          </section>
        )}
        {goal.review && (
          <section>
            <h2>Check these against the video</h2>
            <ul className="notes">{goal.review.unsure.map((n) => <li key={n}>{n}</li>)}</ul>
          </section>
        )}
      </aside>

      <Timeline goal={goal} t={t} selected={selected} problems={problems} onSeek={seek} onSelect={setSelected} onGrab={grab} onKey={(from, to) => {
        const base = start.current;
        if (base) preview(edit.moveKey(base, selected, from, to));
      }} onDrop={drop} />

      {panel === "verify" && (
        <div className="panel" role="dialog" aria-label="Mark verified">
          <h2>Does it match the real goal?</h2>
          {problems.length ? (
            <p>Fix the {problems.length} movement {problems.length === 1 ? "problem" : "problems"} on the right first.</p>
          ) : (
            <p>Only verified goals go into the daily game. If you change the movement later, it goes back to draft.</p>
          )}
          <div className="buttons">
            {!problems.length && <button className="go" onClick={() => { commit(edit.verify(goal)); setPanel(""); setNote(onSave ? "Verified. Press Save to keep it." : "Verified. Use Import or copy to send it."); }}>Yes, it matches the video</button>}
            <button onClick={() => setPanel("")}>{problems.length ? "OK" : "Not yet"}</button>
          </div>
        </div>
      )}
      {panel === "json" && <FilePanel goal={goal} saves={Boolean(onSave)} onBring={bring} onClose={() => setPanel("")} />}
    </div>
  );
}

/** A number that only counts once you finish typing it. */
function Num({ id, label, value, step, disabled, onChange }: { id: string; label?: string; value: number; step: number; disabled?: boolean; onChange: (v: number) => void }) {
  const [text, setText] = useState<string>();
  const send = () => {
    const v = Number(text);
    if (text?.trim() && Number.isFinite(v) && Math.abs(v - value) > 0.004) onChange(v);
    setText(undefined);
  };
  return <input id={id} aria-label={label} type="number" min={0} step={step} disabled={disabled} value={text ?? value.toFixed(2)} onChange={(e) => setText(e.target.value)} onBlur={send} onKeyDown={(e) => e.key === "Enter" && send()} />;
}

type FacingProps = { faces: Face[]; now: number; onSeek: (t: number) => void; onBall: () => void; onTime: (i: number, from: number, to: number) => void; onRemove: (i: number) => void };

function Facing({ faces, now, onSeek, onBall, onTime, onRemove }: FacingProps) {
  return (
    <>
      <h3>Which way they face</h3>
      <p>Drag the arrow beside the player to turn them. Anywhere you have not set, it follows their movement.</p>
      <ul className="parts">
        {faces.map((f, i) => (
          <li key={i} className={i === now ? "on" : ""}>
            <button onClick={() => onSeek(f.from)}>{f.at === "ball" ? "the ball" : "set way"}</button>
            <Num id={`face-from-${i}`} label="Faces this way from" value={f.from} step={0.02} onChange={(v) => onTime(i, v, f.to)} />
            to
            <Num id={`face-to-${i}`} label="Faces this way until" value={f.to} step={0.02} onChange={(v) => onTime(i, f.from, v)} />
            <button aria-label="Remove this facing" onClick={() => onRemove(i)}>Remove</button>
          </li>
        ))}
      </ul>
      <div className="buttons">
        <button onClick={onBall}>Face the ball here</button>
      </div>
    </>
  );
}

function Moves({ person, t, onSeek, onChange }: { person: PlayerEvent[]; t: number; onSeek: (t: number) => void; onChange: (i: number, e: PlayerEvent | null) => void }) {
  const [type, setType] = useState<PlayerEvent["type"]>("lunge");
  return (
    <>
      <h3>Special moves</h3>
      <ul className="parts">
        {person.map((e, i) => (
          <li key={i}>
            <button onClick={() => onSeek(e.t)}>{e.type.replace("-", " ")}</button>
            at
            <Num id={`move-${i}`} value={e.t} step={0.02} onChange={(v) => onChange(i, { ...e, t: Math.max(0, v) })} />
            <button aria-label={`Remove ${e.type}`} onClick={() => onChange(i, null)}>Remove</button>
          </li>
        ))}
      </ul>
      <div className="buttons">
        <select id="move-type" aria-label="Special move" value={type} onChange={(e) => setType(e.target.value as PlayerEvent["type"])}>
          {MOVES.map((m) => <option key={m} value={m}>{m.replace("-", " ")}</option>)}
        </select>
        <button onClick={() => onChange(person.length, { t, type })}>Add here</button>
      </div>
    </>
  );
}

function FilePanel({ goal, saves, onBring, onClose }: { goal: Goal; saves: boolean; onBring: (text: string) => string | undefined; onClose: () => void }) {
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const out = useMemo(() => formatGoal(goal), [goal]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(out);
      setNote("Copied.");
    } catch {
      box.current?.select();
      setNote("Your browser blocked copying. The text is selected, so press Cmd+C.");
    }
  };
  return (
    <div className="panel wide" role="dialog" aria-label="Import or copy">
      <h2>Goal file</h2>
      <p>{saves ? "Copy this goal as a file, or paste one to load it." : "Copy this goal and paste it into our chat, and I will save it to the project. You can also paste a file here to load it."}</p>
      <textarea id="goal-out" ref={box} readOnly value={out} aria-label="This goal" />
      <div className="buttons">
        <button className="go" onClick={copy}>Copy goal</button>
        {saves && <a href={`data:application/json;charset=utf-8,${encodeURIComponent(out)}`} download={`${goal.id}.json`}>Download file</a>}
      </div>
      <textarea id="goal-in" value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste a goal file here" aria-label="Goal file to load" />
      <div className="buttons">
        <button disabled={!text.trim()} onClick={() => setNote(onBring(text) ?? "")}>Load this file</button>
        <button onClick={onClose}>Close</button>
      </div>
      <p role="status">{note}</p>
    </div>
  );
}
