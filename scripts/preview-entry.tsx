import "@fontsource/gochi-hand/latin-400.css";
import "@fontsource/atkinson-hyperlegible/latin-400.css";
import "@fontsource/atkinson-hyperlegible/latin-700.css";
import "../app/globals.css";
import { createRoot } from "react-dom/client";
import { MovementLab } from "../components/MovementLab";
import files from "goals:all";
import { goalSchema } from "../lib/goals/schema";

const goals = files.map((g) => goalSchema.parse(g));
createRoot(document.getElementById("root")!).render(<MovementLab goals={goals} />);
