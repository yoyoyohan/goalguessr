import "@fontsource/gochi-hand/latin-400.css";
import "@fontsource/atkinson-hyperlegible/latin-400.css";
import "@fontsource/atkinson-hyperlegible/latin-700.css";
import "../app/globals.css";
import { createRoot } from "react-dom/client";
import { MovementLab } from "../components/MovementLab";
import bergkamp from "../goals/bergkamp-1998.json";
import carlos from "../goals/roberto-carlos-1997.json";
import before from "../goals/archive/maradona-1986-from-memory.json";
import maradona from "../goals/maradona-1986.json";
import { goalSchema } from "../lib/goals/schema";

const TABS = ["Maradona: traced", "Maradona: before", "Roberto Carlos", "Bergkamp"];
const goals = [maradona, before, carlos, bergkamp].map((g) => goalSchema.parse(g));
createRoot(document.getElementById("root")!).render(<MovementLab goals={goals} tabs={TABS} />);
