/* Arrow keys on the landscape: a grid of two lanes per sector (gx) and rows
   from front to back (gy), as the prototype's navItems. ArrowUp moves back a
   row, which is up on screen. */
import { SECTOR_IDS } from "./encoding";
import type { DayModel } from "./types";

export type NavKey = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown" | "Home" | "End";
type Cell = { id: string; gx: number; gy: number };

function cells(m: DayModel): Cell[] {
  const out: Cell[] = [];
  m.sectors.forEach((s) => {
    const si = SECTOR_IDS.indexOf(s.id);
    s.slots.forEach((sl, i) => out.push({ id: sl.id, gx: si * 2 + (i % 2), gy: Math.floor(i / 2) }));
  });
  return out.sort((a, b) => a.gx - b.gx || a.gy - b.gy);
}

/** The slot a key moves to. With nothing (or something not on this day) selected, the loudest slot. */
export function moveSelection(m: DayModel, from: string | null, key: NavKey): string | null {
  const nav = cells(m);
  if (!nav.length) return null;
  const here = from ? nav.find((n) => n.id === from) : undefined;
  if (!here) return m.loudestSlot ?? nav[0].id;
  if (key === "Home") return nav[0].id;
  if (key === "End") {
    const last = nav.reduce((p, n) => (n.gx > p.gx || (n.gx === p.gx && n.gy > p.gy) ? n : p));
    return last.id;
  }
  const dx = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0;
  const dy = key === "ArrowUp" ? 1 : key === "ArrowDown" ? -1 : 0;
  const cost = (n: Cell) => (dx ? Math.abs(n.gx - here.gx) + 3 * Math.abs(n.gy - here.gy) : Math.abs(n.gy - here.gy) + 3 * Math.abs(n.gx - here.gx));
  const next = nav
    .filter((n) => (dx ? Math.sign(n.gx - here.gx) === dx : Math.sign(n.gy - here.gy) === dy))
    .sort((a, b) => cost(a) - cost(b))[0];
  return next ? next.id : here.id;
}
