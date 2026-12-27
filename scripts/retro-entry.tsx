import "@fontsource/gochi-hand/latin-400.css";
import "@fontsource/shrikhand/latin-400.css";
import "@fontsource/barlow-condensed/latin-500.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "../components/retro/retro.css";
import { createRoot } from "react-dom/client";
import { RetroGame } from "../components/retro/RetroGame";

import files from "goals:all";
import { goalSchema } from "../lib/goals/schema";

const goals = files.map((g) => goalSchema.parse(g));
createRoot(document.getElementById("root")!).render(<RetroGame goals={goals} clips={false} tryout />);
