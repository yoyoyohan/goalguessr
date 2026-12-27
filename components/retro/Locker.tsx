"use client";

import { type ReactNode, useState } from "react";
import { type Ball, BALLS, type Career, type Kit, RANKS, rankFor, TRAILS } from "@/lib/game/career";
import { backName, BOOTS, FABRIC, HAIR, HAIR_COLOURS, type Outfit, type Pattern, PATTERNS, shuffleKit, SKINS } from "@/lib/game/outfit";
import type { View } from "@/lib/three/locker";
import { Icon } from "./icons";
import { Dressing } from "./Spinner";

type Props = {
  career: Career;
  kit: Kit;
  points: number;
  /** Everything is unlocked. Only in the preview. */
  open: boolean;
  onPick: (change: Partial<Career>) => void;
};

const TABS = { kit: "Kit", boots: "Boots", ball: "Ball", you: "You" } as const;
type Tab = keyof typeof TABS;
const PATTERN_NAMES: Record<Pattern, string> = { plain: "Plain", stripes: "Stripes", hoops: "Hoops", sash: "Sash", halves: "Halves", chevron: "Chevron", pinstripes: "Pinstripes", fade: "Fade" };
const HAIR_NAMES = { short: "Short", buzz: "Buzz cut", curls: "Curls", bun: "Top knot", ponytail: "Ponytail", mohawk: "Mohawk", none: "None" };
const COLOUR_NAMES: Record<string, string> = {
  "#d23f2c": "Red", "#8c1f3a": "Claret", "#e67a2c": "Orange", "#f0b32f": "Gold", "#2f8a4b": "Green", "#7fd1b0": "Mint", "#3f8f9f": "Teal", "#7cc4f0": "Sky", "#2b3a68": "Navy", "#6b3fa0": "Purple", "#f29ac0": "Pink", "#f8efd8": "Cream", "#ffffff": "White", "#1c1a17": "Black",
  "#1c1512": "Black", "#4a2d1b": "Dark brown", "#8a5a2b": "Brown", "#d9b45b": "Blond", "#b8452a": "Red", "#e8e4da": "Silver", "#e667a0": "Pink",
};

/** Where players dress their own figure and pick a ball. The rank they have reached unlocks more. */
export function Locker({ career, kit, points, open, onPick }: Props) {
  const [tab, setTab] = useState<Tab>("kit");
  const [back, setBack] = useState(false);
  const rank = rankFor(points);
  const level = open ? RANKS.length : rank.index;
  const { outfit, ball } = kit;
  const trail = TRAILS.find((t) => t.colour === kit.trail) ?? TRAILS[0];
  const wear = (part: Partial<Outfit>) => onPick({ outfit: { ...outfit, ...part } });
  const view: View = tab === "ball" ? "ball" : tab === "boots" ? "boots" : tab === "kit" && back ? "back" : "player";

  return (
    <main className="page locker">
      <h1>Your locker</h1>
      <div className="wardrobe">
        <section className="peg">
          <Dressing outfit={outfit} ball={ball} view={view} label={view === "ball" ? `${ball.name}. ${ball.about}.` : "Your player"} />
          <p>{tab === "ball" ? ball.about : "Drag to turn. Your player takes the penalty on the home page."}</p>
          <div className="actions">
            {tab === "kit" && (
              <button className="ghost" aria-pressed={back} onClick={() => setBack(!back)}>
                {back ? "See the front" : "See the back"}
              </button>
            )}
            {tab !== "ball" && (
              <button className="ghost" onClick={() => wear(shuffleKit(outfit, level))}>
                Surprise me
              </button>
            )}
          </div>
        </section>
        <section className="rail">
          <div className="tabs" role="tablist" aria-label="Locker">
            {(Object.keys(TABS) as Tab[]).map((t) => (
              <button key={t} role="tab" aria-selected={t === tab} onClick={() => setTab(t)}>
                {TABS[t]}
              </button>
            ))}
          </div>
          {tab === "kit" && (
            <>
              <h2>Shirt</h2>
              <div className="patterns" role="group" aria-label="Shirt pattern">
                {PATTERNS.map((p) => (
                  <button key={p} aria-pressed={p === outfit.pattern} onClick={() => wear({ pattern: p })}>
                    <ShirtArt pattern={p} shirt={outfit.shirt} second={outfit.second} />
                    {PATTERN_NAMES[p]}
                  </button>
                ))}
              </div>
              <Swatches label="Main colour" from={FABRIC} value={outfit.shirt} onPick={(shirt) => wear({ shirt })} />
              <Swatches label="Second colour" from={FABRIC} value={outfit.second} onPick={(second) => wear({ second })} />
              <div className="lettering">
                <label>
                  Name on the back
                  <input value={outfit.name} maxLength={12} autoComplete="off" spellCheck={false} onFocus={() => setBack(true)} onChange={(e) => wear({ name: backName(e.target.value) })} />
                </label>
                <label>
                  Number
                  <input value={outfit.number} inputMode="numeric" autoComplete="off" onFocus={(e) => { setBack(true); e.target.select(); }} onChange={(e) => wear({ number: Number(e.target.value.replace(/\D/g, "").slice(-2)) })} />
                </label>
              </div>
              <Swatches label="Shorts" from={FABRIC} value={outfit.shorts} onPick={(shorts) => wear({ shorts })} />
              <Swatches label="Socks" from={FABRIC} value={outfit.socks} onPick={(socks) => wear({ socks })} />
            </>
          )}
          {tab === "boots" && (
            <>
              <h2>Boots</h2>
              <p>The scorer wears these in every goal you watch.</p>
              <Picks list={BOOTS} chosen={outfit.boots} level={level} onPick={(boots) => wear({ boots })}>
                {(b) => <BootArt upper={b.upper} accent={b.accent} sole={b.sole} high={b.high} />}
              </Picks>
            </>
          )}
          {tab === "ball" && (
            <>
              <h2>Ball</h2>
              <Picks list={BALLS} chosen={ball.id} level={level} onPick={(id) => onPick({ ball: id })}>
                {(b) => <BallArt ball={b} />}
              </Picks>
              <h2>Shot line</h2>
              <Picks list={TRAILS} chosen={trail.id} level={level} onPick={(id) => onPick({ trail: id })}>
                {(t) => <span className="swatch thin" style={{ background: t.colour }} />}
              </Picks>
            </>
          )}
          {tab === "you" && (
            <>
              <Swatches label="Skin" from={SKINS} value={outfit.skin} onPick={(skin) => wear({ skin })} />
              <h2>Hair</h2>
              <div className="choice" role="group" aria-label="Hair">
                {HAIR.map((h) => (
                  <button key={h} aria-pressed={h === outfit.hair} onClick={() => wear({ hair: h })}>
                    {HAIR_NAMES[h]}
                  </button>
                ))}
              </div>
              <Swatches label="Hair colour" from={HAIR_COLOURS} value={outfit.hairColour} onPick={(hairColour) => wear({ hairColour })} />
            </>
          )}
        </section>
      </div>
      <section>
        <h2>The way up</h2>
        <p className="lead">
          You have {points} career {points === 1 ? "point" : "points"}. Every goal you name, in any mode, adds more. {open && "Everything is unlocked in this preview."}
        </p>
        <ol className="rungs">
          {RANKS.map((r, i) => (
            <li key={r.name} className={i < rank.index ? "past" : i === rank.index ? "now" : ""} aria-current={i === rank.index ? "step" : undefined}>
              <b>{r.from}</b>
              {r.name}
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}

function Swatches({ label, from, value, onPick }: { label: string; from: string[]; value: string; onPick: (c: string) => void }) {
  return (
    <div className="dyes" role="group" aria-label={label}>
      <span>{label}</span>
      <div>
        {from.map((c, i) => (
          <button key={c} aria-pressed={c === value} aria-label={COLOUR_NAMES[c] ?? `Tone ${i + 1}`} title={COLOUR_NAMES[c]} style={{ background: c }} onClick={() => onPick(c)} />
        ))}
      </div>
    </div>
  );
}

function Picks<T extends { id: string; name: string; rank: number }>({ list, chosen, level, onPick, children }: { list: T[]; chosen: string; level: number; onPick: (id: string) => void; children: (item: T) => ReactNode }) {
  return (
    <ul className="picks">
      {list.map((x) => {
        const locked = x.rank > level;
        return (
          <li key={x.id}>
            <button disabled={locked} aria-pressed={x.id === chosen} onClick={() => onPick(x.id)}>
              {children(x)}
              <span>
                {x.name}
                {locked && (
                  <small>
                    <Icon name="lock" /> {RANKS[x.rank].name}
                  </small>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

const TORSO = "M15 3L3 9L7 20L12 18V38H32V18L37 20L41 9L29 3Q22 9 15 3Z";
function ShirtArt({ pattern, shirt, second }: { pattern: Pattern; shirt: string; second: string }) {
  const marks: Partial<Record<Pattern, ReactNode>> = {
    stripes: <path d="M13 0H17V40H13ZM21 0H25V40H21ZM29 0H33V40H29Z" />,
    pinstripes: <path d="M13 0H14V40H13ZM17 0H18V40H17ZM21.5 0H22.5V40H21.5ZM26 0H27V40H26ZM30 0H31V40H30Z" />,
    hoops: <path d="M0 9H44V15H0ZM0 21H44V27H0ZM0 33H44V39H0Z" />,
    halves: <path d="M22 0H44V40H22Z" />,
    sash: <path d="M8 4L15 0L37 36L30 40Z" />,
    chevron: <path d="M8 13L22 23L36 13V20L22 30L8 20Z" />,
    fade: <path d="M0 27H44V40H0Z" />,
  };
  return (
    <svg className="shirt" viewBox="0 0 44 40" aria-hidden="true">
      <clipPath id={`cut-${pattern}`}>
        <path d={TORSO} />
      </clipPath>
      <path d={TORSO} fill={shirt} />
      <g clipPath={`url(#cut-${pattern})`} fill={second}>
        {marks[pattern]}
      </g>
      <path d={TORSO} fill="none" stroke="#1c1a17" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}

function BootArt({ upper, accent, sole, high }: { upper: string; accent: string; sole: string; high?: boolean }) {
  return (
    <svg className="bootart" viewBox="0 0 56 44" aria-hidden="true" stroke="#1c1a17" strokeWidth="2.2" strokeLinejoin="round">
      <path d={`M6 34V${high ? 6 : 14}H22L25 20Q36 24 47 27Q53 29 52 34Z`} fill={upper} />
      <path d="M12 31Q19 20 26 28T42 31" fill="none" stroke={accent} strokeWidth="3.4" strokeLinecap="round" />
      <path d="M5 34H52V37H5Z" fill={sole} />
      <path d="M10 38V42M18 38V42M36 38V42M44 38V42" strokeWidth="4" stroke={accent} />
    </svg>
  );
}

function BallArt({ ball: { base, patch, accent = patch, build } }: { ball: Ball }) {
  const art = {
    thirtytwo: <path d="M23 15L31 21L28 30H18L15 21ZM23 1L30 5L23 9L16 5ZM45 19L41 27L36 20L39 12ZM1 19L5 27L10 20L7 12ZM35 42L27 45L30 36L38 34ZM11 42L19 45L16 36L8 34Z" fill={patch} />,
    strips: <path d="M1 16H45M1 30H45M16 16V30M30 16V30M10 4L14 16M36 4L32 16M10 42L14 30M36 42L32 30" stroke="#3b2013" strokeWidth="2" fill="none" />,
    twelve: <><path d="M23 12L26 19L34 20L28 25L30 33L23 29L16 33L18 25L12 20L20 19Z" fill={patch} /><circle cx="23" cy="23" r="15" fill="none" stroke={accent} strokeWidth="2" /></>,
    eight: <><path d="M23 13L33 31H13Z" fill={patch} /><path d="M3 12Q14 14 18 2M43 12Q32 14 28 2M12 44Q23 34 34 44" fill="none" stroke={accent} strokeWidth="3" /></>,
    six: <><path d="M4 12Q26 8 24 23T42 34" fill="none" stroke={patch} strokeWidth="5" /><path d="M34 4Q38 26 23 23T12 42" fill="none" stroke={accent} strokeWidth="5" /></>,
  }[build];
  return (
    <svg className="ballart" viewBox="0 0 46 46" aria-hidden="true">
      <clipPath id={`round-${build}`}>
        <circle cx="23" cy="23" r="22" />
      </clipPath>
      <g clipPath={`url(#round-${build})`}>
        <path d="M0 0H46V46H0Z" fill={base} />
        {art}
      </g>
      <circle cx="23" cy="23" r="21.5" fill="none" stroke="#1c1a17" strokeWidth="2" />
    </svg>
  );
}
