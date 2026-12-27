import "@fontsource/gochi-hand/latin-400.css";
import "@fontsource/shrikhand/latin-400.css";
import "@fontsource/barlow-condensed/latin-500.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@/components/retro/retro.css";
import { RetroGame } from "@/components/retro/RetroGame";
import { GAME_NAME } from "@/config/game";
import { loadGoals } from "@/lib/goals/load";

export default function Home() {
  // The answers are still in the page, so the game itself only runs on your own computer until guesses are checked on the server.
  if (process.env.NODE_ENV !== "production") return <RetroGame goals={loadGoals()} tryout />;
  return (
    <div className="retro">
      <main className="soon">
        <h1>{GAME_NAME}</h1>
        <p>Five famous goals a day, redrawn. Kick-off is coming soon.</p>
      </main>
    </div>
  );
}
