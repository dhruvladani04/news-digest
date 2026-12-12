/* Usage counts with Umami Cloud, as on the current dashboard (README ->
   Analytics). Off unless the build set NEXT_PUBLIC_UMAMI_WEBSITE_ID, which
   Netlify does on production deploys only. Cookieless; Do Not Track is
   honoured. To watch events locally: localStorage.digestTrackDebug = "1". */

export const UMAMI_ID = (process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID ?? "").trim();

type Props = Record<string, string | number | boolean>;
declare global {
  interface Window { umami?: { track(name: string, data?: Props): void } }
}

const queue: [string, Props | undefined][] = [];

export function track(name: string, props?: Props) {
  if (typeof window === "undefined") return;
  try {
    if (localStorage.getItem("digestTrackDebug") === "1") console.info("[track]", name, props ?? {});
  } catch {}
  if (!UMAMI_ID) return;
  try {
    if (window.umami?.track) window.umami.track(name, props);
    else if (queue.length < 50) queue.push([name, props]);
  } catch { /* counting must never break the page */ }
}

/** Called when the Umami script has loaded: send what was queued. */
export function flushTrack() {
  queue.splice(0).forEach(([n, p]) => window.umami?.track(n, p));
}
