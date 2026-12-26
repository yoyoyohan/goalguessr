import { type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import { youtubeId } from "@/lib/goals/reference";
import type { Goal } from "@/lib/goals/schema";

/** What the editor needs from any video: go somewhere, play, stop, and say where it is. */
export type Film = { seek: (t: number) => void; play: (rate: number) => void; pause: () => void; now: () => number | undefined; running: () => boolean };

type YTPlayer = {
  seekTo: (t: number, exact: boolean) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  setPlaybackRate: (r: number) => void;
  getCurrentTime: () => number;
  getPlayerState: () => number;
  destroy: () => void;
};
type YT = { Player: new (el: HTMLElement, options: object) => YTPlayer };
declare global {
  interface Window {
    YT?: YT;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let api: Promise<YT> | undefined;
const loadApi = () =>
  (api ??= new Promise<YT>((ready, fail) => {
    if (window.YT?.Player) return ready(window.YT);
    window.onYouTubeIframeAPIReady = () => ready(window.YT!);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      api = undefined;
      fail(new Error("YouTube could not be reached"));
    };
    document.head.append(script);
  }));

const OWNER_SAYS_NO = [101, 150, 153];

/** The real goal, from YouTube's own player or from a file that never leaves this computer. */
export function Video({ goal, youtube, film, onLine }: { goal: Goal; youtube: boolean; film: Ref<Film>; onLine: (videoTime: number) => void }) {
  const [file, setFile] = useState<{ url: string; name: string }>();
  const [trouble, setTrouble] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer>(null);
  const id = youtubeId(goal.referenceUrl);
  const online = youtube && !file && id && goal.referenceEmbed !== false;
  const start = useRef(0);
  start.current = goal.referenceStart ?? 0;

  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);

  useEffect(() => {
    if (!online) return;
    let gone = false;
    let made: YTPlayer | undefined;
    setTrouble("");
    loadApi()
      .then((yt) => {
        if (gone || !slot.current) return;
        const el = document.createElement("div");
        slot.current.replaceChildren(el);
        made = new yt.Player(el, {
          videoId: id,
          width: "100%",
          height: "100%",
          playerVars: { playsinline: 1, rel: 0, start: Math.floor(start.current) },
          events: {
            onReady: () => !gone && (player.current = made!),
            onError: (e: { data: number }) => setTrouble(OWNER_SAYS_NO.includes(e.data) ? "The owner does not let this video play here. Open it on YouTube, or load a file." : "YouTube could not play this video."),
          },
        });
      })
      .catch((e: Error) => !gone && setTrouble(e.message));
    return () => {
      gone = true;
      player.current = null;
      made?.destroy();
    };
  }, [online, id]);

  useImperativeHandle(film, () => ({
    seek: (t) => {
      if (video.current) video.current.currentTime = Math.max(0, t);
      else player.current?.seekTo(Math.max(0, t), true);
    },
    play: (rate) => {
      if (video.current) {
        video.current.playbackRate = rate;
        video.current.play().catch(() => undefined);
      } else {
        player.current?.setPlaybackRate(rate);
        player.current?.playVideo();
      }
    },
    pause: () => {
      video.current?.pause();
      player.current?.pauseVideo();
    },
    now: () => (video.current ? (video.current.readyState ? video.current.currentTime : undefined) : player.current?.getCurrentTime()),
    running: () => (video.current ? !video.current.paused && !video.current.seeking && video.current.readyState > 2 : player.current?.getPlayerState() === 1),
  }));

  const line = () => {
    const now = video.current?.currentTime ?? player.current?.getCurrentTime();
    if (now !== undefined) onLine(now);
  };

  return (
    <section className="film">
      <div className="screen">
        {file ? <video ref={video} src={file.url} controls playsInline muted preload="auto" /> : online ? <div ref={slot} className="slot" /> : <p>{youtube ? "No video can play here for this goal." : "Load a video of this goal from your computer to compare it with the sketch."}</p>}
      </div>
      {trouble && !file && <p className="trouble">{trouble}</p>}
      <div className="buttons">
        <label className="file">
          {file ? "Change file" : "Load a video file"}
          <input id="video-file" type="file" accept="video/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) setFile({ url: URL.createObjectURL(f), name: f.name }); }} />
        </label>
        {file && <button onClick={() => setFile(undefined)}>Close file</button>}
        {goal.referenceUrl && !file && <a href={goal.referenceUrl} target="_blank" rel="noreferrer">Open on YouTube</a>}
      </div>
      {(file || online) && (
        <div className="sync">
          <p>Out of step? Find the same moment in both, then press the button.</p>
          <button onClick={line}>Line up here</button>
        </div>
      )}
      {file && <p className="small">{file.name} stays on this computer. It is never uploaded.</p>}
    </section>
  );
}
