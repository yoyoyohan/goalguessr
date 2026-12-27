"use client";

import { type FormEvent, type MouseEvent, useState } from "react";
import { canPlayTogether } from "@/lib/draw/room";
import { cleanName, CODE, newCode, readRoomCode } from "@/lib/draw/rules";
import { Icon } from "./icons";
import { loadName } from "./storage";

type Props = {
  title: string;
  about: string;
  /** Which kind of room, since their codes have different lengths. */
  game: keyof typeof CODE;
  invited?: string;
  busy: boolean;
  trouble: string;
  onEnter: (name: string, code: string, create: boolean) => void;
  onLeave: () => void;
};

/** Where you give your name, then open a room or join a friend's. */
export function Door({ title, about, game, invited, busy, trouble, onEnter, onLeave }: Props) {
  const [name, setName] = useState(loadName);
  const [text, setText] = useState(invited ?? "");
  const [wrong, setWrong] = useState("");
  const go = (create: boolean) => (e: FormEvent | MouseEvent) => {
    e.preventDefault();
    const code = create ? newCode(CODE[game]) : readRoomCode(text, CODE[game]);
    if (!cleanName(name)) return setWrong("Type your name first, so friends know who you are.");
    if (!code) return setWrong(`That code doesn't look right. It's ${game === "draw" ? "four" : "five"} letters.`);
    setWrong("");
    onEnter(cleanName(name), code, create);
  };
  return (
    <main className="page door">
      <button className="plain back-link" onClick={onLeave}>
        Back
      </button>
      <h1>{title}</h1>
      <p className="lead">{about}</p>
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
              <p>You get a code to send to your {game === "draw" ? "friends" : "friend"}.</p>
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
        <p className="lead">Playing live isn&apos;t open here yet.</p>
      )}
    </main>
  );
}
