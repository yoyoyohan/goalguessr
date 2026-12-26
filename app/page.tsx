import Link from "next/link";
import { GAME_NAME } from "@/config/game";

export default function Home() {
  return (
    <main>
      <h1>{GAME_NAME}</h1>
      <p>The daily game arrives in Phase 3.</p>
      {process.env.NODE_ENV !== "production" && <Link href="/lab">Open the movement test</Link>}
    </main>
  );
}
