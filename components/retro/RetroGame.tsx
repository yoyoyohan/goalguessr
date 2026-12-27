"use client";

import { useEffect, useMemo, useState } from "react";
import { GoalStage } from "@/components/GoalStage";
import { GAME_NAME } from "@/config/game";
import { badges } from "@/lib/game/badges";
import { type Career, type Kit, kitFor, NEW_CAREER } from "@/lib/game/career";
import { readRoomCode } from "@/lib/draw/rules";
import { readCode } from "@/lib/game/challenge";
import { bootsFor, type Outfit } from "@/lib/game/outfit";
import { shuffled } from "@/lib/game/random";
import { dayNumber, GOALS_A_DAY, goalsFor } from "@/lib/game/schedule";
import { points, type Round, total } from "@/lib/game/score";
import { loadSongs } from "@/lib/game/songs";
import { isMuted, setMuted, sound, wake } from "@/lib/game/sound";
import type { Goal } from "@/lib/goals/schema";
import { Album } from "./Album";
import { type Challenge, type Fixture, Home } from "./Home";
import { Draw } from "./Draw";
import { How } from "./How";
import { Icon, type Glyph } from "./icons";
import { Locker } from "./Locker";
import { Match } from "./Match";
import { Quick, type QuickMode } from "./Quick";
import { type Ended, Results } from "./Results";
import { Stats } from "./Stats";
import { type Day, loadAlbum, loadCareer, loadDays, loadNight, loadProgress, localDate, saveCareer, saveDay, saveNight, saveProgress, saveSticker, type Sticker, streak } from "./storage";

type Tab = "play" | "album" | "locker" | "stats";
type Page = Tab | "how" | "ticket" | "watch";
const LABELS: Record<Tab, string> = { play: "Play", album: "Album", locker: "Locker", stats: "Stats" };
const ICONS: Record<Tab, Glyph> = { play: "play", album: "album", locker: "locker", stats: "stats" };

/** The day before the first matchday. The real one is set at launch. */
const FIRST_DAY = "2026-12-25";
const matchday = (date: string) => Math.max(dayNumber(date) - dayNumber(FIRST_DAY), 1);
/** How many past days are offered. */
const PAST = 14;

/** What is being played right now. */
type Game = ({ type: "match" } & Omit<Ended, "rounds"> & { date?: string }) | { type: "quick"; mode: QuickMode } | { type: "draw"; code?: string };

/**
 * `goals` is every goal in the album. Each day's five are dealt from it.
 * `clips` plays the official video inside the page. Some places the preview is shown do not allow that, so there it is a link.
 * `tryout` lets you play today's five again and unlocks the whole locker. Never switch it on for the live site.
 */
export function RetroGame({ goals: all, clips = true, tryout = false }: { goals: Goal[]; clips?: boolean; tryout?: boolean }) {
  const [page, setPage] = useState<Page>("play");
  const [game, setGame] = useState<Game>();
  const [ended, setEnded] = useState<Ended>();
  const [watching, setWatching] = useState<Goal>();
  const [date, setDate] = useState(() => localDate());
  const [today, setToday] = useState<Day>();
  const [days, setDays] = useState<Day[]>([]);
  const [stickers, setStickers] = useState<Sticker[]>([]);
  const [career, setCareer] = useState<Career>(NEW_CAREER);
  const [dared, setDared] = useState<Challenge>();
  const [night, setNight] = useState(false);
  const [quiet, setQuiet] = useState(false);

  useEffect(() => {
    const saved = loadDays();
    setDays(saved);
    setStickers(loadAlbum());
    setCareer(loadCareer());
    setToday(loadProgress() ?? saved.find((d) => d.date === localDate() && !d.late));
    setNight(loadNight());
    setQuiet(isMuted());
    loadSongs();
    const link = new URLSearchParams(location.search);
    const code = link.get("c");
    if (code) setDared(readCode(code, all));
    const room = readRoomCode(link.get("room") ?? "");
    if (room) setGame({ type: "draw", code: room });
    // A page left open overnight moves on to the new day.
    const check = () => setDate(localDate());
    document.addEventListener("visibilitychange", check);
    const id = setInterval(check, 30_000);
    return () => {
      document.removeEventListener("visibilitychange", check);
      clearInterval(id);
    };
  }, [all]);

  const goals = useMemo(() => {
    // A day that has been started keeps its goals, even if new ones have been added since.
    const kept = today?.date === date ? today.ids?.map((id) => all.find((g) => g.id === id)) : undefined;
    return kept?.length && kept.every((g) => g !== undefined) ? (kept as Goal[]) : goalsFor(all, date);
  }, [all, date, today]);
  const rounds = today?.date === date ? today.rounds : [];
  const finished = rounds.length >= goals.length;
  // Nothing from today's five turns up anywhere else until they have been played.
  const pool = useMemo(() => (finished ? all : all.filter((g) => !goals.includes(g))), [all, goals, finished]);
  const earned = days.reduce((sum, d) => sum + total(d.rounds), 0) + career.extra + (finished ? 0 : total(rounds));
  const { ball, trail, outfit: worn } = kitFor(career, earned, tryout);
  const dressed = JSON.stringify(worn);
  // Points go up during a game. The picture must only be rebuilt when the ball or line really changes.
  const kit = useMemo<Kit>(() => {
    const outfit = JSON.parse(dressed) as Outfit;
    return { ball, trail, outfit, boots: bootsFor(outfit).upper };
  }, [ball, trail, dressed]);
  const run = streak(days);
  const fixtures = useMemo<Fixture[]>(() => {
    const hands = Math.floor(all.length / GOALS_A_DAY);
    const count = Math.max(Math.min(matchday(date) - 1, PAST, hands - 1), 0);
    return Array.from({ length: count }, (_, i) => {
      const past = localDate(i + 1);
      return { number: matchday(past), date: past, done: days.find((d) => d.date === past) };
    });
  }, [all, date, days]);

  const go = (next: Page) => {
    setPage(next);
    setGame(undefined);
    sound.crowd(false);
    window.scrollTo(0, 0);
  };
  const start = (next: Game) => {
    wake();
    sound.whistle();
    sound.crowd(true);
    setGame(next);
    window.scrollTo(0, 0);
  };
  const daily = { type: "match", kind: "daily", title: `Matchday ${matchday(date)}`, number: matchday(date), goals, date } satisfies Game;
  const again = () => start({ type: "match", kind: "again", title: `Matchday ${matchday(date)} again`, goals });
  const train = (from: Goal[], title: string) => start({ type: "match", kind: "training", title, goals: shuffled(from).slice(0, GOALS_A_DAY).sort((a, b) => a.difficulty - b.difficulty), from });
  const duel = () => start({ type: "match", kind: "duel", title: "Duel", goals: shuffled(pool).slice(0, GOALS_A_DAY).sort((a, b) => a.difficulty - b.difficulty) });
  const draw = (code?: string) => {
    wake();
    setGame({ type: "draw", code });
    window.scrollTo(0, 0);
  };
  const challenge = (c: Challenge) => {
    setDared(undefined);
    // Sent from today's game: it is played as today's game, not spoiled by a side match.
    if (c.goals.every((g) => goals.includes(g))) {
      if (!finished) return start({ ...daily, target: c.score });
      setEnded({ ...daily, rounds, target: c.score });
      return go("ticket");
    }
    start({ type: "match", kind: "challenge", title: "Challenge", goals: c.goals, target: c.score });
  };
  const change = (part: Partial<Career>) => setCareer((c) => saveCareer({ ...c, ...part }));
  const watch = (g: Goal) => {
    setWatching(g);
    go("watch");
  };

  const mute = () => {
    wake();
    setMuted(!quiet);
    setQuiet(!quiet);
  };
  const lights = () => {
    saveNight(!night);
    setNight(!night);
  };

  if (game?.type === "quick") {
    return (
      <Quick
        mode={game.mode}
        pool={pool}
        goals={all}
        best={career[game.mode]}
        night={night}
        quiet={quiet}
        kit={kit}
        onEnd={(score) => setCareer((c) => saveCareer({ ...c, extra: c.extra + score, [game.mode]: Math.max(c[game.mode], score) }))}
        onLeave={() => go("play")}
        onMute={mute}
      />
    );
  }

  if (game?.type === "draw") return <Draw pool={pool} all={all} code={game.code} night={night} quiet={quiet} onLeave={() => go("play")} onMute={mute} />;

  if (game) {
    const { kind, date: on, goals: five } = game;
    const ids = five.map((g) => g.id);
    const keep = (day: Day) => {
      setToday(day);
      saveProgress(day);
    };
    return (
      <Match
        key={ids.join()}
        goals={five}
        played={kind === "daily" ? rounds : undefined}
        missed={kind === "daily" ? today?.misses : undefined}
        about={game.target !== undefined ? `Your friend scored ${game.target}. Beat it.` : kind === "daily" ? undefined : game.title}
        last="See your ticket"
        clips={clips}
        night={night}
        quiet={quiet}
        kit={kit}
        onMute={mute}
        onLeave={() => go("play")}
        onMiss={(misses) => kind === "daily" && keep({ date: on!, ids, rounds, misses })}
        onRound={(next: Round[]) => {
          const latest = next[next.length - 1];
          if (latest.solved) setStickers(saveSticker({ id: ids[next.length - 1], misses: latest.misses }));
          if (kind === "daily") {
            keep({ date: on!, ids, rounds: next });
            if (next.length === five.length) setDays(saveDay({ date: on!, ids, rounds: next }));
          } else if (kind === "late") {
            if (next.length === five.length) setDays(saveDay({ date: on!, ids, rounds: next, late: true }));
          } else if (kind !== "again") change({ extra: career.extra + points(latest) });
        }}
        onFinish={(next) => {
          setEnded({ ...game, rounds: next });
          go("ticket");
        }}
      />
    );
  }

  const tab: Tab | undefined = page === "how" ? undefined : page === "ticket" ? "play" : page === "watch" ? "album" : page;
  return (
    <div className={`retro ${night ? "night" : ""} ${page === "play" ? "" : "inside"}`}>
      <header className="top">
        <button className="logo" onClick={() => go("play")}>
          {GAME_NAME}
        </button>
        <nav aria-label="Main">
          {(Object.keys(LABELS) as Tab[]).map((p) => (
            <button key={p} aria-current={tab === p ? "page" : undefined} onClick={() => go(p)}>
              <Icon name={ICONS[p]} />
              {LABELS[p]}
            </button>
          ))}
        </nav>
        <span className="switches">
          <button onClick={() => go("how")} aria-label="How to play" title="How to play">
            <Icon name="help" />
          </button>
          <button aria-pressed={night} onClick={lights} aria-label="Floodlights" title="Floodlights">
            <Icon name={night ? "moon" : "sun"} />
          </button>
          <button aria-pressed={!quiet} onClick={mute} aria-label="Sound" title="Sound">
            <Icon name={quiet ? "mute" : "sound"} />
          </button>
        </span>
      </header>
      {dared && page === "play" && (
        <div className="dare" role="status">
          <p>
            A friend scored <b>{dared.score}</b> on five goals. Can you beat it?
          </p>
          <button className="kick" onClick={() => challenge(dared)}>
            Accept
          </button>
        </div>
      )}
      {page === "album" ? (
        <Album goals={all} stickers={stickers} badges={badges(days, stickers.length, run, career)} onWatch={watch} />
      ) : page === "watch" && watching ? (
        <main className="page theatre">
          <h1>{watching.scorer}</h1>
          <p className="lead">
            {watching.finalScore}. {watching.competition}, {watching.year}.
          </p>
          <GoalStage goal={watching} look={night ? "night" : "day"} names kit={kit} />
          <button className="ghost" onClick={() => go("album")}>
            Back to the album
          </button>
        </main>
      ) : page === "locker" ? (
        <Locker career={career} kit={kit} points={earned} open={tryout} onPick={change} />
      ) : page === "stats" ? (
        <Stats days={days} best={career} onPlay={() => go("play")} />
      ) : page === "how" ? (
        <How onPlay={() => (finished ? go("play") : start(daily))} />
      ) : page === "ticket" && ended ? (
        <Results
          {...ended}
          streak={run}
          career={earned}
          onWatch={watch}
          onHome={() => go("play")}
          onAgain={() => (ended.kind === "again" ? again() : train(ended.from ?? pool, ended.title))}
        />
      ) : (
        <Home
          goals={goals}
          all={all}
          pool={pool}
          rounds={rounds}
          matchday={matchday(date)}
          streak={run}
          points={earned}
          best={career}
          fixtures={fixtures}
          night={night}
          kit={kit}
          finished={finished}
          onPlay={() => start(daily)}
          onTicket={() => {
            setEnded({ ...daily, rounds });
            go("ticket");
          }}
          onAgain={tryout ? again : undefined}
          onDuel={duel}
          onDraw={draw}
          onQuick={(mode) => start({ type: "quick", mode })}
          onTheme={train}
          onFixture={(f) => start({ type: "match", kind: "late", title: `Matchday ${f.number}`, number: f.number, goals: goalsFor(all, f.date), date: f.date })}
          onChallenge={challenge}
          onLocker={() => go("locker")}
          onHow={() => go("how")}
        />
      )}
    </div>
  );
}
