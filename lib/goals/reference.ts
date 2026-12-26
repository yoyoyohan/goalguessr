import type { Goal } from "./schema";

/** The video id in a YouTube link, or nothing for any other address. */
export function youtubeId(url: string): string | undefined {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^(www|m)\./, "");
    const id = host === "youtu.be" ? u.pathname.slice(1) : host === "youtube.com" ? u.searchParams.get("v") : null;
    return id && /^[\w-]{11}$/.test(id) ? id : undefined;
  } catch {
    return undefined;
  }
}

/** The official player, set to show just the goal. Nothing when the owner does not allow it. */
export function clipUrl(goal: Goal): string | undefined {
  const id = youtubeId(goal.referenceUrl);
  if (!id || goal.referenceEmbed === false) return undefined;
  const start = Math.floor(goal.referenceStart ?? 0);
  const end = Math.ceil((goal.referenceStart ?? 0) + goal.duration);
  const options = new URLSearchParams({ autoplay: "1", playsinline: "1", rel: "0", start: String(start) });
  if (goal.referenceStart !== undefined) options.set("end", String(end));
  return `https://www.youtube-nocookie.com/embed/${id}?${options}`;
}

/** The same moment on YouTube itself. */
export const watchUrl = (goal: Goal) => `${goal.referenceUrl}${goal.referenceStart ? `&t=${Math.floor(goal.referenceStart)}s` : ""}`;
