"use client";

import { type FormEvent, type PointerEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { GoalStage } from "@/components/GoalStage";
import { GAME_NAME } from "@/config/game";
import { BOARD_HEIGHT, type Mark, paintBoard, type Tool } from "@/lib/draw/board";
import { canPlayTogether, openRoom } from "@/lib/draw/room";
import { ARTIST_POINTS, CHOICES, cleanName, MOST_PEOPLE, newCode, readRoomCode, type State } from "@/lib/draw/rules";
import { Session, type View } from "@/lib/draw/session";
import { sound } from "@/lib/game/sound";
import { watchUrl } from "@/lib/goals/reference";
import type { Goal } from "@/lib/goals/schema";
import { Icon } from "./icons";
import { NameEntry } from "./NameEntry";
import { Flip, ShareButton, site } from "./parts";
import { loadName, saveName } from "./storage";

type Props = {
  /** Goals the artist may be offered. Today's five stay out until they have been played. */
  pool: Goal[];
  all: Goal[];
  /** From an invitation. */
  code?: string;
  night: boolean;
  quiet: boolean;
  onLeave: () => void;
  onMute: () => void;
};

/** One friend is shown a famous goal and draws it live. The rest race to name the scorer. */
export function Draw({ pool, all, code: invited, night, quiet, onLeave, onMute }: Props) {
  const [table, setTable] = useState<{ session: Session; code: string }>();
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState("");
  const now = useRef<Session>(undefined);
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      now.current?.leave();
    };
  }, []);

  const enter = async (name: string, code: string, create: boolean) => {
    saveName(name);
    setTrouble("");
    setBusy(true);
    try {
      const room = await openRoom(code);
      if (gone.current) return room.leave();
      now.current = new Session(room, name, create, pool, all);
      setTable({ session: now.current, code });
    } catch {
      setTrouble("Couldn't connect to the room. Check your internet and try again.");
    }
    setBusy(false);
  };
  const back = () => {
    now.current?.leave();
    now.current = undefined;
    setTable(undefined);
  };

  return (
    <div className={`retro sketching inside ${night ? "night" : ""}`}>
      {table ? <Table {...table} all={all} night={night} quiet={quiet} onBack={back} onMute={onMute} /> : <Door invited={invited} busy={busy} trouble={trouble} onEnter={enter} onLeave={onLeave} />}
    </div>
  );
}

function Door({ invited, busy, trouble, onEnter, onLeave }: { invited?: string; busy: boolean; trouble: string; onEnter: (name: string, code: string, create: boolean) => void; onLeave: () => void }) {
  const [name, setName] = useState(loadName);
  const [text, setText] = useState(invited ?? "");
  const [wrong, setWrong] = useState("");
  const go = (create: boolean) => (e: FormEvent | React.MouseEvent) => {
    e.preventDefault();
    const code = create ? newCode() : readRoomCode(text);
    if (!cleanName(name)) return setWrong("Type your name first, so friends know who you are.");
    if (!code) return setWrong("That code doesn't look right. It's four letters.");
    setWrong("");
    onEnter(cleanName(name), code, create);
  };
  return (
    <main className="page door">
      <button className="plain back-link" onClick={onLeave}>
        Back
      </button>
      <h1>Draw the goal</h1>
      <p className="lead">One of you draws a famous goal. Everyone else races to name the scorer. For 2 to {MOST_PEOPLE} friends.</p>
      {canPlayTogether() ? (
        <>
          <label className="named">
            Your name
            <input value={name} maxLength={14} autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
          </label>
          {(wrong || trouble) && (
            <p className="sorry" role="alert">
              <Icon name="help" /> {wrong || trouble}
            </p>
          )}
          <div className="ways">
            <section className={invited ? "second" : ""}>
              <h2>Start a room</h2>
              <p>You get a code to send to your friends.</p>
              <button className="kick" disabled={busy} onClick={go(true)}>
                {busy ? "Opening" : "Start a room"}
              </button>
            </section>
            <form onSubmit={go(false)}>
              <h2>Join a friend</h2>
              <input aria-label="Room code" placeholder="Room code" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
              <button className="kick" disabled={busy}>
                Join
              </button>
            </form>
          </div>
        </>
      ) : (
        <p className="lead">Drawing rooms aren&apos;t open here yet.</p>
      )}
    </main>
  );
}

type TableProps = { session: Session; code: string; all: Goal[]; night: boolean; quiet: boolean; onBack: () => void; onMute: () => void };

function Table({ session, code, all, night, quiet, onBack, onMute }: TableProps) {
  const view = useSyncExternalStore(session.subscribe, session.read);
  const { state, me } = view;
  const phase = state?.phase;
  const won = state?.right.length ?? 0;
  useEffect(() => {
    if (phase === "draw") sound.whistle();
  }, [phase]);
  useEffect(() => {
    if (won) sound.right();
  }, [won]);

  const inside = state?.people.some((p) => p.id === me && p.here);
  const full = state && !inside && state.people.filter((p) => p.here).length >= MOST_PEOPLE;
  return (
    <>
      <header className="scorebar">
        <button className="logo" onClick={onBack}>
          <Icon name="back" />
          <span>Leave</span>
        </button>
        <strong className="room">Room {code}</strong>
        <span className="score">
          {phase && phase !== "lobby" && phase !== "over" && <Clock view={view} />}
          <button className="mute" aria-pressed={!quiet} aria-label="Sound" onClick={onMute}>
            <Icon name={quiet ? "mute" : "sound"} />
          </button>
        </span>
      </header>
      {!state || !inside ? (
        <Waiting code={code} full={Boolean(full)} />
      ) : phase === "lobby" ? (
        <Lobby session={session} state={state} me={me} code={code} />
      ) : phase === "over" ? (
        <Final session={session} state={state} me={me} onBack={onBack} />
      ) : (
        <Turn session={session} view={view} state={state} all={all} night={night} />
      )}
    </>
  );
}

function Waiting({ code, full }: { code: string; full: boolean }) {
  const [long, setLong] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setLong(true), 8000);
    return () => clearTimeout(id);
  }, []);
  return (
    <main className="page door">
      <h1>{full ? "This room is full" : long ? "Nobody's there" : "Finding the room"}</h1>
      <p className="lead" role="status">
        {full ? `A room holds ${MOST_PEOPLE} people. You'll get in if someone leaves.` : long ? `Nobody has room ${code} open right now. Check the code with your friend. You'll join by yourself once they open it.` : "One moment."}
      </p>
    </main>
  );
}

function Clock({ view }: { view: View }) {
  const [left, setLeft] = useState(0);
  const { left: at, at: since } = view;
  useEffect(() => {
    const tick = () => setLeft(Math.max(Math.ceil((at - (Date.now() - since)) / 1000), 0));
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [at, since]);
  return (
    <span className={`clock ${left <= 10 ? "low" : ""}`}>
      <Flip value={String(left).padStart(2, "0")} label={`${left} seconds left`} />
    </span>
  );
}

function Lobby({ session, state, me, code }: { session: Session; state: State; me: string; code: string }) {
  const { people, settings, host } = state;
  const hosting = host === me;
  const url = site();
  const invite = `Draw the goal with me in ${GAME_NAME}.\n${url ? `${url}/?room=${code}` : `Room code: ${code}`}`;
  return (
    <main className="page lobby">
      <section className="codecard">
        <p>Room code</p>
        <strong aria-label={[...code].join(" ")}>{code}</strong>
        <ShareButton text={invite} label="Invite friends" className="ghost" />
      </section>
      <section>
        <h2>
          In the room <small>{people.length} of {MOST_PEOPLE}</small>
        </h2>
        <ul className="squad">
          {people.map((p) => (
            <li key={p.id}>
              <Shirt name={p.name} />
              <span>{p.name}</span>
              {p.id === me ? <em>You</em> : p.id === host && <em>Host</em>}
            </li>
          ))}
        </ul>
      </section>
      <section className="setup">
        {hosting ? (
          <>
            <Choice label="Turns each" value={settings.rounds} from={CHOICES.rounds} onPick={(rounds) => session.change({ ...settings, rounds })} />
            <Choice label="Seconds to draw" value={settings.seconds} from={CHOICES.seconds} onPick={(seconds) => session.change({ ...settings, seconds })} />
            <button className="kick" disabled={people.length < 2} onClick={session.start}>
              {people.length < 2 ? "Waiting for a friend" : "Start the game"}
            </button>
          </>
        ) : (
          <p className="lead" role="status">
            {settings.rounds} {settings.rounds === 1 ? "turn" : "turns"} each, {settings.seconds} seconds to draw. Waiting for {people.find((p) => p.id === host)?.name} to start.
          </p>
        )}
      </section>
      <ul className="brief">
        <li>The artist picks one of three goals, and can watch it before and while they draw.</li>
        <li>Name the scorer for 4 to 10 points. Faster is better.</li>
        <li>The artist gets {ARTIST_POINTS} points for each friend who gets it. No writing the name!</li>
      </ul>
    </main>
  );
}

function Choice({ label, value, from, onPick }: { label: string; value: number; from: number[]; onPick: (n: number) => void }) {
  return (
    <div className="choice" role="group" aria-label={label}>
      <span>{label}</span>
      {from.map((n) => (
        <button key={n} aria-pressed={n === value} onClick={() => onPick(n)}>
          {n}
        </button>
      ))}
    </div>
  );
}

const SHIRTS = ["#d23f2c", "#2b3a68", "#e67a2c", "#3f8f9f", "#6b4327", "#24693a"];
function Shirt({ name }: { name: string }) {
  let n = 0;
  for (const c of name) n += c.charCodeAt(0);
  return (
    <svg className="shirt" viewBox="0 0 44 40" aria-hidden="true">
      <path d="M15 3L3 9L7 20L12 18V38H32V18L37 20L41 9L29 3Q22 9 15 3Z" fill={SHIRTS[n % SHIRTS.length]} stroke="#1c1a17" strokeWidth="2.5" strokeLinejoin="round" />
      <text x="22" y="29" textAnchor="middle" fontSize="17" fontWeight="700" fill="#fff">
        {[...name][0]?.toUpperCase()}
      </text>
    </svg>
  );
}

const TOOLS: { id: Tool; name: string }[] = [
  { id: "pen", name: "Pen" },
  { id: "attacker", name: "Attacker" },
  { id: "defender", name: "Defender" },
  { id: "ball", name: "Ball" },
];

function Turn({ session, view, state, all, night }: { session: Session; view: View; state: State; all: Goal[]; night: boolean }) {
  const { me, goal, options, marks, hints, lines, close } = view;
  const [tool, setTool] = useState<Tool>("attacker");
  const [peek, setPeek] = useState(false);
  const drawer = state.people.find((p) => p.id === state.order[state.turn]);
  const mine = drawer?.id === me;
  const mineRight = state.right.find((r) => r.id === me);
  const shown = goal ?? all.find((g) => g.id === state.answer);

  if (state.phase === "reveal")
    return (
      <main className="page after">
        <h1>{shown ? shown.scorer : "Time's up"}</h1>
        {shown && (
          <p className="lead">
            {shown.finalScore}. {shown.competition}, {shown.year}.
          </p>
        )}
        <div className="compare">
          <figure>
            <Board marks={marks} />
            <figcaption>{mine ? "Your drawing" : `${drawer?.name}'s drawing`}</figcaption>
          </figure>
          {shown && (
            <figure>
              <GoalStage goal={shown} simple names look={night ? "night" : "day"} />
              <figcaption>
                The goal.{" "}
                <a href={watchUrl(shown)} target="_blank" rel="noreferrer">
                  Watch the real one
                </a>
              </figcaption>
            </figure>
          )}
        </div>
        <People state={state} me={me} gains />
      </main>
    );

  if (state.phase === "pick" && !goal)
    return (
      <main className="page picking">
        {mine ? (
          <>
            <h1>You&apos;re drawing</h1>
            <p className="lead">Pick a goal. Don&apos;t worry if you&apos;ve forgotten it, you can watch it as you draw.</p>
            <ul className="deals">
              {options.map((g) => (
                <li key={g.id}>
                  <button onClick={() => session.choose(g)}>
                    <small>{g.difficulty <= 2 ? "Easier" : g.difficulty === 3 ? "Medium" : "Harder"}</small>
                    <strong>{g.scorer}</strong>
                    <span>
                      {g.attackingTeam} v {g.defendingTeam}
                    </span>
                    <span>
                      {g.competition}, {g.year}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <h1>{drawer?.name} is up</h1>
            <p className="lead" role="status">
              They&apos;re choosing a goal. Get ready to guess.
            </p>
          </>
        )}
        <People state={state} me={me} />
      </main>
    );

  return (
    <main className="easel">
      <section className="paper">
        <Board marks={marks} session={mine ? session : undefined} tool={tool} />
        {peek && goal && (
          <div className="peek" role="dialog" aria-label="The goal you are drawing">
            <GoalStage goal={goal} simple names look={night ? "night" : "day"} />
            <div>
              <button className="kick" onClick={() => setPeek(false)}>
                Back to drawing
              </button>
              <a className="ghost" href={watchUrl(goal)} target="_blank" rel="noreferrer">
                Official clip
              </a>
            </div>
          </div>
        )}
      </section>
      <section className="side">
        {mine && goal ? (
          <>
            <div className="tools" role="group" aria-label="Drawing tools">
              {TOOLS.map((t) => (
                <button key={t.id} aria-pressed={tool === t.id} onClick={() => setTool(t.id)}>
                  <ToolArt id={t.id} />
                  {t.name}
                </button>
              ))}
              <button onClick={session.undo} disabled={!marks.length}>
                <Icon name="undo" />
                Undo
              </button>
              <button onClick={session.clear} disabled={!marks.length}>
                <Icon name="bin" />
                Clear
              </button>
            </div>
            <div className="secret">
              <p>
                Draw <strong>{goal.scorer}</strong> {goal.finalScore}, {goal.year}
              </p>
              <button className="kick" aria-expanded={peek} onClick={() => setPeek(!peek)}>
                {peek ? "Hide the goal" : "Show me the goal"}
              </button>
            </div>
          </>
        ) : (
          <>
            <h2>
              Who scored it? <small>{drawer?.name} is drawing</small>
            </h2>
            <ul className="hints" aria-label="Hints">
              {["Competition", "Year", "Initials"].map((h, i) => (
                <li key={h} className={hints[i] ? "open" : ""}>
                  <small>{h}</small>
                  <strong>{hints[i] ?? "?"}</strong>
                </li>
              ))}
            </ul>
            {mineRight ? (
              <p className="gotit" role="status">
                You got it! <b>+{mineRight.points}</b>
              </p>
            ) : (
              <>
                {close && (
                  <p className="note" role="status">
                    <b>So close. Check the spelling.</b>
                  </p>
                )}
                <NameEntry onName={session.guess} />
              </>
            )}
          </>
        )}
        <ul className="shouts" aria-label="Guesses" aria-live="polite">
          {[...lines].reverse().slice(0, 8).map((l) => (
            <li key={l.key} className={l.kind}>
              <b>{l.who}</b> {l.kind === "right" ? "got it!" : l.kind === "close" ? "is very close" : l.text}
            </li>
          ))}
        </ul>
        <People state={state} me={me} />
      </section>
    </main>
  );
}

function ToolArt({ id }: { id: Tool }) {
  return (
    <svg viewBox="0 0 28 24" className="tool" aria-hidden="true">
      {id === "attacker" && <circle cx="14" cy="12" r="8.5" fill="#22355f" stroke="#1c1a17" strokeWidth="2" />}
      {id === "defender" && <rect x="6" y="4" width="16" height="16" fill="#d23f2c" stroke="#1c1a17" strokeWidth="2" />}
      {id === "pen" && <path d="M4 17Q9 4 14 12T24 7" fill="none" stroke="#1c1a17" strokeWidth="3" strokeLinecap="round" />}
      {id === "ball" && <path d="M3 18L25 6" fill="none" stroke="#1f6fb0" strokeWidth="4" strokeDasharray="6 4" />}
    </svg>
  );
}

function People({ state, me, gains = false }: { state: State; me: string; gains?: boolean }) {
  const by = state.order[state.turn];
  return (
    <ol className="table">
      {[...state.people].sort((a, b) => b.score - a.score).filter((p) => p.here || p.score).map((p) => {
        const right = state.right.find((r) => r.id === p.id);
        const gain = p.id === by ? state.right.length * ARTIST_POINTS : (right?.points ?? 0);
        return (
          <li key={p.id} className={`${right ? "got" : ""} ${p.here ? "" : "away"} ${p.id === me ? "me" : ""}`}>
            <Shirt name={p.name} />
            <span>
              {p.name}
              {p.id === by && state.phase !== "over" && <small>Artist</small>}
              {!p.here && <small>Left</small>}
            </span>
            {gains && <em>+{gain}</em>}
            <b>{p.score}</b>
          </li>
        );
      })}
    </ol>
  );
}

function Final({ session, state, me, onBack }: { session: Session; state: State; me: string; onBack: () => void }) {
  const best = Math.max(...state.people.map((p) => p.score));
  const top = state.people.filter((p) => p.score === best);
  const enough = state.people.filter((p) => p.here).length > 1;
  return (
    <main className="page after">
      <h1>{top.length > 1 ? "Honours even" : top[0].id === me ? "You win!" : `${top[0].name} wins!`}</h1>
      <People state={state} me={me} />
      <div className="actions">
        {state.host === me && enough && (
          <button className="kick" onClick={session.start}>
            Play again
          </button>
        )}
        <button className="ghost" onClick={onBack}>
          Leave the room
        </button>
      </div>
      {state.host !== me && <p role="status">{state.people.find((p) => p.id === state.host)?.name} can start another game.</p>}
      {!enough && <p>Everyone else has left.</p>}
    </main>
  );
}

/** The pitch. With a session it can be drawn on. */
function Board({ marks, session, tool = "pen" }: { marks: Mark[]; session?: Session; tool?: Tool }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(marks);
  useEffect(() => {
    latest.current = marks;
    const c = canvas.current;
    if (!c) return;
    const paint = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const [w, h] = [Math.round(c.clientWidth * dpr), Math.round(c.clientHeight * dpr)];
      const ctx = c.getContext("2d");
      if (!w || !ctx) return;
      if (c.width !== w || c.height !== h) [c.width, c.height] = [w, h];
      paintBoard(ctx, w, h, latest.current);
    };
    paint();
    const watch = new ResizeObserver(paint);
    watch.observe(c);
    return () => watch.disconnect();
  }, [marks]);

  const at = (e: { clientX: number; clientY: number }): [number, number] => {
    const box = canvas.current!.getBoundingClientRect();
    const k = 1000 / box.width;
    const keep = (n: number, most: number) => Math.round(Math.min(Math.max(n, 0), most));
    return [keep((e.clientX - box.left) * k, 1000), keep((e.clientY - box.top) * k, BOARD_HEIGHT)];
  };
  const press = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!session || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    session.down(tool, ...at(e));
  };
  return (
    <canvas
      ref={canvas}
      className={`pitch ${session ? "live" : ""}`}
      style={{ aspectRatio: `1000 / ${BOARD_HEIGHT}` }}
      role="img"
      aria-label={session ? "The pitch. Draw here." : "The drawing"}
      onPointerDown={press}
      onPointerMove={(e) => {
        if (!session || !e.isPrimary || !e.buttons) return;
        // Fast strokes report several points at once.
        const all = e.nativeEvent.getCoalescedEvents?.() ?? [];
        for (const p of all.length ? all : [e.nativeEvent]) session.move(...at(p));
      }}
      onPointerUp={() => session?.up()}
      onPointerCancel={() => session?.up()}
    />
  );
}
