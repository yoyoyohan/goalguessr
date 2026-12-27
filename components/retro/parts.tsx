import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Clue } from "@/lib/game/clues";
import { points, type Round } from "@/lib/game/score";

/** Numbers on an old stadium board. Each one flips when it changes. */
export function Flip({ value, label }: { value: string; label?: string }) {
  return (
    <span className="flip" role="text" aria-label={label ?? value}>
      {[...value].map((c, i) =>
        c === ":" || c === "/" ? (
          <i key={i} aria-hidden="true">
            {c}
          </i>
        ) : (
          <b key={`${i}${c}`} aria-hidden="true">
            {c}
          </b>
        ),
      )}
    </span>
  );
}

const two = (n: number) => String(Math.floor(n)).padStart(2, "0");

/** Time left until midnight where the player is. */
export function Countdown() {
  const [left, setLeft] = useState("--:--:--");
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const s = (new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime()) / 1000;
      setLeft(`${two(s / 3600)}:${two((s / 60) % 60)}:${two(s % 60)}`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return <Flip value={left} label="Time until the next game" />;
}

export const outcome = (r: Round | undefined) => (!r ? "todo" : !r.solved ? "missed" : r.misses ? "helped" : "first");
const WORDS = { todo: "not played", missed: "missed", helped: "solved with clues", first: "first try" };

export function Dots({ rounds, count, current }: { rounds: Round[]; count: number; current?: number }) {
  return (
    <ol className="dots">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className={outcome(rounds[i])} aria-current={i === current ? "step" : undefined} aria-label={`Goal ${i + 1}: ${WORDS[outcome(rounds[i])]}`}>
          {rounds[i] ? points(rounds[i]) : i + 1}
        </li>
      ))}
    </ol>
  );
}

type ClueProps = { clues: Clue[]; open: number; replaying: boolean; onReplay: () => void };

/** Album cards that turn over. The celebration card is a button that plays the replay. */
export function Clues({ clues, open, replaying, onReplay }: ClueProps) {
  return (
    <ul className="clues">
      {clues.map(({ name, value, replay }, i) => (
        <li key={name} className={`${i < open ? "open" : ""} ${replay ? "replay" : ""}`}>
          <div className="turn">
            <div className="back" aria-hidden={i < open}>
              <span>{name}</span>
            </div>
            {replay ? (
              <button className="front" aria-pressed={replaying} disabled={i >= open} aria-hidden={i >= open} onClick={onReplay}>
                <small>{name}</small>
                <strong>{replaying ? "Back to goal" : value}</strong>
              </button>
            ) : (
              <div className="front" aria-hidden={i >= open}>
                <small>{name}</small>
                <strong>{i < open ? value : ""}</strong>
              </div>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

const TAPE = ["#f0b32f", "#f8efd8", "#d23f2c", "#7fb58d"];

/** Ticker tape falling from the stands. `after` is in seconds. */
export function Tape({ count, after }: { count: number; after: number }) {
  return (
    <span className="tape" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i
          key={i}
          style={{
            left: `${(i * 61.8) % 100}%`,
            background: TAPE[i % TAPE.length],
            animationDelay: `${after + ((i * 37) % 100) / 90}s`,
            animationDuration: `${1.5 + ((i * 53) % 100) / 80}s`,
            rotate: `${(i * 47) % 180}deg`,
          }}
        />
      ))}
    </span>
  );
}

/** Leans a card towards the finger or mouse, with a sheen that moves across it. */
export function Tilt({ children, className = "" }: { children: ReactNode; className?: string }) {
  const card = useRef<HTMLDivElement>(null);
  const lean = (x: number, y: number) => {
    const style = card.current?.style;
    style?.setProperty("--rx", `${(-y * 16).toFixed(1)}deg`);
    style?.setProperty("--ry", `${(x * 20).toFixed(1)}deg`);
    style?.setProperty("--sheen", `${(50 + x * 90).toFixed(0)}%`);
  };
  return (
    <div
      className={`tilt ${className}`}
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        lean((e.clientX - box.left) / box.width - 0.5, (e.clientY - box.top) / box.height - 0.5);
      }}
      onPointerLeave={() => lean(0, 0)}
    >
      <div className="leaning" ref={card}>
        {children}
      </div>
    </div>
  );
}

/** The real site's address. Inside a preview or on this computer a link would not open for anyone else. */
export const site = () => (location.protocol === "https:" && !/claude/.test(location.hostname) ? location.origin : "");

/** Copies text, or opens the phone's own share sheet. Shows the text itself if neither is allowed. */
export function ShareButton({ text, label, className = "kick" }: { text: string; label: string; className?: string }) {
  const [state, setState] = useState<"" | "copied" | "manual">("");
  const share = async () => {
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) return await navigator.share({ text });
    } catch (e) {
      // Closing the share sheet is not a failure.
      if (e instanceof DOMException && e.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("manual");
    }
  };
  return (
    <>
      <button className={className} onClick={share}>
        {state === "copied" ? "Copied" : label}
      </button>
      {state === "manual" && <pre>{text}</pre>}
    </>
  );
}
