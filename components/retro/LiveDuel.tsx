"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { GoalStage } from "@/components/GoalStage";
import { GAME_NAME } from "@/config/game";
import { openRoom } from "@/lib/draw/room";
import { COUNT_MS, type Duel, DuelSession, PLAY_MS } from "@/lib/duel/session";
import type { Kit } from "@/lib/game/career";
import { sound } from "@/lib/game/sound";
import type { Goal } from "@/lib/goals/schema";
import { Door } from "./Door";
import { Shirt } from "./Draw";
import { Icon } from "./icons";
import { Flip, ShareButton, site } from "./parts";
import { saveName } from "./storage";

type Props = {
  pool: Goal[];
  all: Goal[];
  code?: string;
  night: boolean;
  quiet: boolean;
  kit: Kit;
  /** Goals won, when a duel has been played to the end. */
  onEnd: (won: number) => void;
  onLeave: () => void;
  onMute: () => void;
};

/** You and a friend see the same goal at the same time. The first to name the scorer wins it. */
export function LiveDuel({ pool, all, code: invited, night, quiet, kit, onEnd, onLeave, onMute }: Props) {
  const [table, setTable] = useState<{ session: DuelSession; code: string }>();
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState("");
  const now = useRef<DuelSession>(undefined);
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
      const room = await openRoom(code, "duel");
      if (gone.current) return room.leave();
      now.current = new DuelSession(room, name, create, pool, all);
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

  return table ? (
    <Table {...table} night={night} quiet={quiet} kit={kit} onEnd={onEnd} onBack={back} onMute={onMute} />
  ) : (
    <div className={`retro sketching inside ${night ? "night" : ""}`}>
      <Door title="Live duel" about="You both see the same goal at the same time. First to name the scorer wins it. Best of five." game="duel" invited={invited} busy={busy} trouble={trouble} onEnter={enter} onLeave={onLeave} />
    </div>
  );
}

type TableProps = { session: DuelSession; code: string } & Pick<Props, "night" | "quiet" | "kit" | "onEnd" | "onMute"> & { onBack: () => void };

function Table({ session, code, night, quiet, kit, onEnd, onBack, onMute }: TableProps) {
  const { duel, me, full } = useSyncExternalStore(session.subscribe, session.read);
  const phase = duel?.phase;
  const mine = duel?.sides.find((s) => s.id === me);
  const winner = phase === "reveal" ? (duel?.winner ?? "") : undefined;
  const counted = useRef(0);
  useEffect(() => {
    if (phase === "count") sound.whistle();
  }, [phase]);
  useEffect(() => {
    if (winner === undefined) return;
    if (winner === me) sound.right();
    else sound.miss();
  }, [winner, me]);
  useEffect(() => {
    if (phase !== "over" || !duel || !mine || counted.current === duel.game) return;
    counted.current = duel.game;
    onEnd(mine.score);
  }, [phase, duel, mine, onEnd]);

  const playing = duel && mine && (phase === "play" || phase === "reveal");
  return (
    <div className={`retro sketching inside ${playing ? "match quick" : ""} ${night ? "night" : ""}`}>
      <header className="scorebar">
        <button className="logo" onClick={onBack}>
          <Icon name="back" />
          <span>Leave</span>
        </button>
        {playing ? <Score duel={duel} me={me} /> : <strong className="room">Duel {code}</strong>}
        <span className="score">
          <button className="mute" aria-pressed={!quiet} aria-label="Sound" onClick={onMute}>
            <Icon name={quiet ? "mute" : "sound"} />
          </button>
        </span>
      </header>
      {!duel || !mine ? (
        <main className="page door">
          <h1>{full ? "This duel is full" : "Finding your friend"}</h1>
          <p className="lead" role="status">
            {full ? "Two people are already playing. Start your own and send them the code." : `Looking for duel ${code}. You'll join as soon as your friend has it open.`}
          </p>
        </main>
      ) : phase === "lobby" ? (
        <Lobby session={session} duel={duel} me={me} code={code} />
      ) : phase === "count" ? (
        <Ready duel={duel} />
      ) : phase === "over" ? (
        <Final session={session} duel={duel} me={me} onBack={onBack} />
      ) : (
        <Round key={`${duel.game}.${duel.at}`} session={session} duel={duel} me={me} night={night} kit={kit} />
      )}
    </div>
  );
}

function Score({ duel, me }: { duel: Duel; me: string }) {
  const [a, b] = [...duel.sides].sort((x) => (x.id === me ? -1 : 1));
  return (
    <strong className="against" aria-label={`${a.name} ${a.score}, ${b?.name} ${b?.score}`}>
      <span>{a.name}</span>
      <Flip value={String(a.score)} label={`${a.score}`} />
      <Flip value={String(b?.score ?? 0)} label={`${b?.score ?? 0}`} />
      <span>{b?.name}</span>
    </strong>
  );
}

function Lobby({ session, duel, me, code }: { session: DuelSession; duel: Duel; me: string; code: string }) {
  const url = site();
  const invite = `Duel me live in ${GAME_NAME}. First to name the scorer wins.\n${url ? `${url}/?live=${code}` : `Duel code: ${code}`}`;
  const host = duel.sides.find((s) => s.id === duel.host);
  const ready = duel.sides.length === 2;
  return (
    <main className="page lobby">
      <section className="codecard long">
        <p>Duel code</p>
        <strong aria-label={[...code].join(" ")}>{code}</strong>
        <ShareButton text={invite} label="Invite a friend" className="ghost" />
      </section>
      <section>
        <h2>Tonight&apos;s line-up</h2>
        <ul className="squad">
          {duel.sides.map((s) => (
            <li key={s.id}>
              <Shirt name={s.name} />
              <span>{s.name}</span>
              {s.id === me && <em>You</em>}
            </li>
          ))}
        </ul>
      </section>
      <section className="setup">
        {duel.host === me ? (
          <button className="kick" disabled={!ready} onClick={session.start}>
            {ready ? "Start the duel" : "Waiting for a friend"}
          </button>
        ) : (
          <p className="lead" role="status">
            Waiting for {host?.name} to start.
          </p>
        )}
      </section>
      <ul className="brief">
        <li>Five goals. The same one plays on both screens.</li>
        <li>Four names, one tap. The quicker right answer wins the goal.</li>
        <li>Pick a wrong name and you sit that goal out.</li>
      </ul>
    </main>
  );
}

function Ready({ duel }: { duel: Duel }) {
  const [n, setN] = useState(COUNT_MS / 1000);
  useEffect(() => {
    const id = setInterval(() => setN((v) => Math.max(v - 1, 1)), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <main className="page ready">
      <h1>{duel.sides.map((s) => s.name).join(" v ")}</h1>
      <p className="total" role="timer">
        {n}
      </p>
    </main>
  );
}

function Round({ session, duel, me, night, kit }: { session: DuelSession; duel: Duel; me: string; night: boolean; kit: Kit }) {
  const goal = session.goal();
  const [names] = useState(session.names);
  const [begun] = useState(() => Date.now());
  const [left, setLeft] = useState(PLAY_MS / 1000);
  const mine = duel.answers[me];
  const other = duel.sides.find((s) => s.id !== me);
  const shown = duel.phase === "reveal";
  useEffect(() => {
    const id = setInterval(() => setLeft(Math.max(Math.ceil((PLAY_MS - (Date.now() - begun)) / 1000), 0)), 250);
    return () => clearInterval(id);
  }, [begun]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const name = names[Number(e.key) - 1];
      if (name) session.answer(name);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [names, session]);
  if (!goal) return null;
  const quick = duel.winner && duel.answers[duel.winner];
  return (
    <main className="field">
      <GoalStage goal={goal} simple look={night ? "night" : "day"} kit={kit} onStrike={kickSound} from={Math.max(goal.strikeTime - 4, 0)} until={goal.ball[goal.ball.length - 1].to + 0.9} />
      <div className="desk">
        <h2>{!shown ? "Who scored it?" : duel.winner === me ? "Your goal!" : duel.winner ? `${other?.name} got it` : "Nobody got it"}</h2>
        <p className="about" role="status">
          {shown
            ? `${goal.scorer}, ${goal.year}.${quick ? ` Named in ${(quick.ms / 1000).toFixed(1)} seconds.` : ""}`
            : mine
              ? mine.right
                ? "Right! Checking who was first."
                : `Not ${mine.name}. It's all on ${other?.name} now.`
              : `Goal ${duel.at + 1} of ${duel.goals.length}. ${left} seconds left.`}
        </p>
        <div className="options">
          {names.map((name, i) => (
            <button key={name} disabled={Boolean(mine) || shown} className={shown && name === goal.scorer ? "right" : name === mine?.name ? (mine.right ? "right" : "wrong") : mine || shown ? "dim" : ""} onClick={() => session.answer(name)}>
              <kbd aria-hidden="true">{i + 1}</kbd>
              {name}
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}
const kickSound = () => sound.kick();

function Final({ session, duel, me, onBack }: { session: DuelSession; duel: Duel; me: string; onBack: () => void }) {
  const mine = duel.sides.find((s) => s.id === me);
  const other = duel.sides.find((s) => s.id !== me);
  const gap = (mine?.score ?? 0) - (other?.score ?? 0);
  return (
    <main className="page fulltime">
      <h1>{duel.left ? `${other?.name ?? "Your friend"} left` : gap > 0 ? "You win!" : gap < 0 ? `${other?.name} wins` : "Honours even"}</h1>
      <p className="total">
        {mine?.score}
        <small> – {other?.score}</small>
      </p>
      <p className="lead">
        {mine?.name} v {other?.name}
      </p>
      <div className="actions">
        {duel.host === me && !duel.left && (
          <button className="kick" onClick={session.start}>
            Rematch
          </button>
        )}
        <button className="ghost" onClick={onBack}>
          Leave the duel
        </button>
      </div>
      {duel.host !== me && !duel.left && <p role="status">{other?.name} can start a rematch.</p>}
    </main>
  );
}
