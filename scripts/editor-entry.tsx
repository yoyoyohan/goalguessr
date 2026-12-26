import "@fontsource/barlow-condensed/latin-500.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "../components/editor/editor.css";
import { createRoot } from "react-dom/client";
import { Editor } from "../components/editor/Editor";
import files from "goals:all";
import { goalSchema } from "../lib/goals/schema";

const goals = files.map((g) => goalSchema.parse(g));
createRoot(document.getElementById("root")!).render(<Editor goals={goals} youtube={false} />);
