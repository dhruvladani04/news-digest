/* "Play the briefing": the day's five biggest stories, eight seconds each. */
import type { DayModel, Slot, Story } from "./types";

export const STOP_MS = 8000;
export const STOPS = 5;

const best = (sl: Slot): Story =>
  sl.kind === "story" ? sl.story : sl.stories.reduce((p, s) => (s.outlets > p.outlets || (s.outlets === p.outlets && s.score > p.score) ? s : p));

/** Up to five slot ids: most outlets first, then the digest's score. A topic counts as its best story. */
export function briefStops(m: DayModel): string[] {
  return m.sectors
    .flatMap((s) => s.slots)
    .map((sl) => ({ id: sl.id, s: best(sl) }))
    .sort((a, b) => b.s.outlets - a.s.outlets || b.s.score - a.s.score)
    .slice(0, STOPS)
    .map((x) => x.id);
}
