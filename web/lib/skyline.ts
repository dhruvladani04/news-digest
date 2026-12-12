/* The landscape drawn flat: the fallback when WebGL is missing, and the
   sticky strip. Same encoding as the 3D scene: height = outlets (log),
   lid = rank glow. Pure geometry; components turn bars into SVG. */
import { SECTOR_COLOR, glowOf, heightOf } from "./encoding";
import { slotStories } from "./model";
import type { DayModel } from "./types";

export type Bar = {
  slotId: string;
  storyId: string;
  x: number; y: number; w: number; h: number;
  color: string;
  lit: number; // lid glow 0..1
  g: number;
  peak: boolean; // the day's loudest story
};

export const skyGeom = (W: number) => {
  const gap = Math.max(8, W * 0.025);
  return { gap, gw: (W - gap * 4) / 5 };
};

/** Room above and below the bars: labels need space for numbers and names. */
export const skyPad = (labels: boolean) => ({ top: labels ? 26 : 3, bottom: labels ? 34 : 3 });

// Like the share image: scale to at least a 16-outlet story, so a quiet day
// stays low instead of stretching to full height.
const FLOOR = heightOf(16);

export function skylineBars(m: DayModel, W: number, H: number, labels: boolean): Bar[] {
  const { top, bottom } = skyPad(labels);
  const base = H - bottom;
  const { gap, gw } = skyGeom(W);
  const sw0 = gw / 10;
  const stories = m.sectors.flatMap((s) => s.slots.flatMap(slotStories));
  const max = Math.max(FLOOR, ...stories.map((x) => heightOf(x.outlets)));
  const out: Bar[] = [];
  m.sectors.forEach((s, si) => {
    const gx = si * (gw + gap);
    s.slots.forEach((sl, i) => {
      const items = slotStories(sl);
      const sw = (sw0 * 0.8) / items.length;
      items.forEach((x, j) => {
        const h = Math.max(2, (heightOf(x.outlets) / max) * (base - top));
        out.push({
          slotId: sl.id,
          storyId: x.id,
          x: gx + i * sw0 + sw0 * 0.1 + j * sw,
          y: base - h,
          w: Math.max(1, sw - 1),
          h,
          color: SECTOR_COLOR[s.id],
          lit: glowOf(x.g),
          g: x.g,
          peak: x.id === m.loudest?.id,
        });
      });
    });
  });
  return out;
}

/** The slot under horizontal position x, or null in a gap or past the last slot. */
export function hitSlot(m: DayModel, W: number, x: number): string | null {
  const { gap, gw } = skyGeom(W);
  const si = Math.floor(x / (gw + gap));
  if (si < 0 || si >= m.sectors.length) return null;
  const local = x - si * (gw + gap);
  if (local < 0 || local > gw) return null;
  const slots = m.sectors[si].slots;
  return slots[Math.floor(local / (gw / 10))]?.id ?? null;
}
