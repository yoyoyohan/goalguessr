import "@fontsource/gochi-hand/latin-400.css";
import "@fontsource/shrikhand/latin-400.css";
import "@fontsource/barlow-condensed/latin-500.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "../components/retro/retro.css";
import { createRoot } from "react-dom/client";
import { RetroGame } from "../components/retro/RetroGame";
import ronaldo from "../goals/ronaldo-2018.json";
import pavard from "../goals/pavard-2018.json";
import messi from "../goals/messi-2017.json";
import neymar from "../goals/neymar-2011.json";
import suarez from "../goals/suarez-2013.json";
import { goalSchema } from "../lib/goals/schema";

const goals = [ronaldo, pavard, messi, neymar, suarez].map((g) => goalSchema.parse(g));
createRoot(document.getElementById("root")!).render(<RetroGame goals={goals} clips={false} />);
