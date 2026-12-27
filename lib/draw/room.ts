/**
 * How players in a room reach each other. The game only needs this much, so the live site can use any service
 * that passes messages on. Messages can get lost, and everyone in the room gets all of them.
 */
export type Room = {
  me: string;
  send: (message: object) => void;
  /** Who is connected now, this player included. */
  people: () => string[];
  listen: (onMessage: (from: string, message: unknown) => void, onPeople: () => void) => void;
  leave: () => void;
};

/** The parts of the preview's own live connection that are used here. */
type Peer = { peer: string; sameTab: boolean; kind: string };
type Live = {
  emit: (topic: string, data: unknown) => Promise<void>;
  on: (topic: string, fn: (m: Peer & { data?: unknown }) => void) => () => void;
  peers: () => readonly Peer[];
  onPeers: (fn: () => void) => () => void;
  leave: () => Promise<void>;
};
type Preview = { use: (name: "room") => Promise<{ join: (name: string) => Promise<Live> } | null> };

const preview = () => (window as unknown as { claude?: Preview }).claude;

/** Whether friends on other devices can join. On your own computer, other tabs can. */
export const canPlayTogether = () => Boolean(preview()) || ["localhost", "127.0.0.1"].includes(location.hostname) || location.protocol === "file:";

/** `game` keeps drawing rooms and duels apart. */
export async function openRoom(code: string, game: "draw" | "duel" = "draw"): Promise<Room> {
  const name = `${game}-${code.toLowerCase()}`;
  const p = preview();
  if (p) return throughPreview(p, name);
  if (canPlayTogether()) return betweenTabs(name);
  throw new Error("no connection");
}

async function throughPreview(p: Preview, name: string): Promise<Room> {
  const lobby = await p.use("room");
  if (!lobby) throw new Error("no connection");
  const live = await lobby.join(name);
  const viewers = () => live.peers().filter((x) => x.kind === "viewer");
  const me = await new Promise<string>((done, fail) => {
    const stop = live.onPeers(() => {
      const mine = viewers().find((x) => x.sameTab);
      if (!mine) return;
      clearTimeout(late);
      done(mine.peer);
      queueMicrotask(() => stop());
    });
    const late = setTimeout(() => {
      stop();
      fail(new Error("no answer"));
    }, 10_000);
  });
  return {
    me,
    send: (m) => void live.emit("draw", m).catch(() => {}),
    people: () => viewers().map((x) => x.peer),
    listen: (onMessage, onPeople) => {
      live.on("draw", (m) => m.kind === "viewer" && !m.sameTab && onMessage(m.peer, m.data));
      live.onPeers(onPeople);
    },
    leave: () => void live.leave().catch(() => {}),
  };
}

/** Tabs of one browser, for trying the game on your own computer. */
function betweenTabs(name: string): Room {
  const me = crypto.randomUUID().slice(0, 8);
  const channel = new BroadcastChannel(name);
  const seen = new Map<string, number>();
  let changed = () => {};
  const beat = () => channel.postMessage({ from: me, beat: true });
  // A closing tab says goodbye. The long wait is because browsers slow down tabs that are out of sight.
  const timer = setInterval(() => {
    beat();
    const before = seen.size;
    for (const [id, at] of seen) if (Date.now() - at > 90_000) seen.delete(id);
    if (seen.size !== before) changed();
  }, 1000);
  const leave = () => {
    clearInterval(timer);
    channel.postMessage({ from: me, bye: true });
    channel.close();
    removeEventListener("pagehide", leave);
  };
  addEventListener("pagehide", leave);
  return {
    me,
    send: (m) => channel.postMessage({ from: me, m }),
    people: () => [me, ...seen.keys()],
    listen: (onMessage, onPeople) => {
      changed = onPeople;
      channel.onmessage = ({ data }: MessageEvent<{ from: string; m?: unknown; bye?: boolean }>) => {
        const fresh = !seen.has(data.from);
        if (data.bye) seen.delete(data.from);
        else seen.set(data.from, Date.now());
        if (fresh || data.bye) onPeople();
        if (data.m) onMessage(data.from, data.m);
      };
      beat();
    },
    leave,
  };
}
