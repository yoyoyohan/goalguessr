import { type FormEvent, type ReactNode, useMemo, useRef, useState } from "react";
import { suggest } from "@/lib/game/match";
import { PLAYERS } from "@/lib/game/players";

/** The box a scorer's name is typed into, with players' names offered as you type. `children` get a way to empty it. */
export function NameEntry({ onName, className = "", children }: { onName: (name: string) => void; className?: string; children?: (clear: () => void) => ReactNode }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const options = useMemo(() => (open ? suggest(text, PLAYERS) : []), [open, text]);

  const pick = (name: string) => {
    setText(name);
    setOpen(false);
    setActive(-1);
    input.current?.focus();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (active >= 0 && options[active]) return pick(options[active]);
    const name = text.trim();
    if (!name) return input.current?.focus();
    pick("");
    onName(name);
  };

  return (
    <form className={`entry ${className}`} onSubmit={submit}>
      {options.length > 0 && (
        <ul id="names" role="listbox" aria-label="Players">
          {options.map((name, i) => (
            <li key={name} id={`name-${i}`} role="option" aria-selected={i === active} onPointerDown={(e) => { e.preventDefault(); pick(name); }}>
              {name}
            </li>
          ))}
        </ul>
      )}
      <input
        ref={input}
        id="guess"
        role="combobox"
        aria-label="Name of the scorer"
        aria-expanded={options.length > 0}
        aria-controls="names"
        aria-activedescendant={active >= 0 ? `name-${active}` : undefined}
        placeholder="Player name"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        value={text}
        onChange={(e) => { setText(e.target.value); setOpen(true); setActive(-1); }}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
          if (!options.length || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
          e.preventDefault();
          setActive((active + (e.key === "ArrowDown" ? 1 : options.length + (active < 0 ? 1 : 0) - 1)) % options.length);
        }}
      />
      <button className="shoot">Shoot</button>
      {children?.(() => setText(""))}
    </form>
  );
}
