/* Where every column of the 3D landscape stands, how it moves between days,
   and how far the camera sits. Pure maths; scene.ts draws it. Ported from
   the prototype's scene3 (design/landscape-prototype/app.js). */
import { SECTOR_IDS, heightOf } from "../encoding";
import type { DayModel, SectorId } from "../types";

export const STEP = 3.7; // distance between sector bands
export const LANE = 0.62; // half the gap between a band's two lanes
export const ROWZ = 1.2; // depth of one row
export const PLATE = 0.14; // thickness of a band's base plate
export const MAIN_W = 0.78;
export const MINI_W = 0.22;
/** Thin columns of a topic, around its slot's centre; at most seven are drawn. */
export const MINI: [number, number][] = [[0, 0], [0.27, 0], [-0.27, 0], [0.135, 0.235], [-0.135, 0.235], [0.135, -0.235], [-0.135, -0.235]];

export const CAMERA = { fov: 30, el: 0.5, az: -0.14, target: [0, 1.2, 0.4] as [number, number, number] };

export type Column = {
  key: string; // slot id, or `${slotId}:${k}` for a topic's k-th story
  slotId: string;
  storyId: string;
  sector: SectorId;
  x: number; z: number;
  w: number; d: number;
  h: number; // column height above the plate
  g: number; // rank position, 1 = best
};

/** One column's move. Heights go from -> to and the footprint from (fx, fz) to (x, z):
    a glide can change place, because a topic forming earlier in its sector moves
    every later slot forward. The scene starts each tween from the mesh's live
    state, so a day change during a morph does not jump. */
export type Move = {
  key: string; kind: "glide" | "sink" | "rise";
  from: number; to: number; fx: number; fz: number; x: number; z: number;
  delay: number; dur: number;
};

export const bandX = (si: number) => (si - 2) * STEP;
export const slotPos = (si: number, i: number) => ({ x: bandX(si) + (i % 2 ? LANE : -LANE), z: 2.4 - Math.floor(i / 2) * ROWZ });

export function layoutDay(m: DayModel): Column[] {
  const out: Column[] = [];
  m.sectors.forEach((s) => {
    const si = SECTOR_IDS.indexOf(s.id);
    s.slots.forEach((sl, i) => {
      const p = slotPos(si, i);
      if (sl.kind === "story") {
        out.push({ key: sl.id, slotId: sl.id, storyId: sl.story.id, sector: s.id, x: p.x, z: p.z, w: MAIN_W, d: MAIN_W, h: heightOf(sl.story.outlets), g: sl.story.g });
        return;
      }
      sl.stories.slice(0, MINI.length).forEach((x, k) => {
        out.push({
          key: `${sl.id}:${k}`, slotId: sl.id, storyId: x.id, sector: s.id,
          x: p.x + MINI[k][0], z: p.z + MINI[k][1], w: MINI_W, d: MINI_W, h: heightOf(x.outlets), g: x.g,
        });
      });
    });
  });
  return out;
}

/** The moves that take the scene from one day to the next (spec -> Motion;
    the approved prototype pacing). Without a previous day everything rises,
    the tallest first. */
export function planMorph(prev: Column[] | null, next: Column[]): Move[] {
  if (!prev) {
    return [...next].sort((a, b) => b.h - a.h).map((c, k) => ({ key: c.key, kind: "rise", from: 0, to: c.h, fx: c.x, fz: c.z, x: c.x, z: c.z, delay: k * 22, dur: 750 }));
  }
  const before = new Map(prev.map((c) => [c.key, c]));
  const after = new Map(next.map((c) => [c.key, c]));
  const moves: Move[] = [];
  for (const c of next) {
    const p = before.get(c.key);
    moves.push(p
      ? { key: c.key, kind: "glide", from: p.h, to: c.h, fx: p.x, fz: p.z, x: c.x, z: c.z, delay: 120, dur: 800 }
      : { key: c.key, kind: "rise", from: 0, to: c.h, fx: c.x, fz: c.z, x: c.x, z: c.z, delay: 380, dur: 650 });
  }
  for (const p of prev) if (!after.has(p.key)) moves.push({ key: p.key, kind: "sink", from: p.h, to: 0, fx: p.x, fz: p.z, x: p.x, z: p.z, delay: 0, dur: 450 });
  return moves;
}

type V3 = [number, number, number];

/** Points that must stay in view: every band's corners and every column's top (with room for its glow). */
export function sceneBounds(cols: Column[]): V3[] {
  const pts: V3[] = [];
  for (let si = 0; si < 5; si++) for (const x of [-1.5, 1.5]) for (const z of [-3.05, 3.9]) pts.push([bandX(si) + x, 0, z]);
  for (const c of cols) pts.push([c.x, PLATE + c.h + 0.7, c.z]);
  return pts;
}

/** Normalised device coordinates of p for an orbit camera looking at target. */
export function projectPoint(p: V3, target: V3, R: number, az: number, el: number, fovDeg: number, aspect: number) {
  const pos: V3 = [target[0] + R * Math.cos(el) * Math.sin(az), target[1] + R * Math.sin(el), target[2] + R * Math.cos(el) * Math.cos(az)];
  const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a: V3): V3 => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
  const f = norm(sub(target, pos));
  const r = norm(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  const d = sub(p, pos);
  const depth = dot(d, f);
  const t = Math.tan((fovDeg * Math.PI) / 360);
  return { x: dot(d, r) / (depth * t * aspect), y: dot(d, u) / (depth * t) };
}

/** The smallest orbit radius at which every point fits, with the prototype's margins.
    90 is a cap: below an aspect of about 0.4 nothing fits and the edges clip. */
export function fitPoints(pts: V3[], aspect: number, fovDeg: number, el: number, az: number, target: V3 = CAMERA.target): number {
  const fits = (R: number) => pts.every((p) => {
    const q = projectPoint(p, target, R, az, el, fovDeg, aspect);
    return Math.abs(q.x) < 0.96 && q.y < 0.88 && q.y > -0.9;
  });
  let lo = 3, hi = 90;
  for (let k = 0; k < 18; k++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) hi = mid; else lo = mid;
  }
  return hi;
}

/** The smallest orbit radius at which the whole day fits. */
export function fitRadius(cols: Column[], aspect: number, fovDeg: number, el: number, az: number, target: V3 = CAMERA.target): number {
  return fitPoints(sceneBounds(cols), aspect, fovDeg, el, az, target);
}
