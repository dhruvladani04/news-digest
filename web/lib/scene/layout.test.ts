import { describe, expect, it } from "vitest";
import { loadDigest } from "../data";
import { buildModel } from "../model";
import type { Digest } from "../types";
import { CAMERA, STEP, bandX, fitPoints, fitRadius, layoutDay, planMorph, projectPoint, sceneBounds } from "./layout";

const dec9 = buildModel(loadDigest("2026-12-09"));
const dec10 = buildModel(loadDigest("2026-12-10"));
const clone = (d: Digest): Digest => JSON.parse(JSON.stringify(d));

describe("layoutDay", () => {
  const cols = layoutDay(dec9);

  it("places one column per slot, ten per sector, inside the sector's band", () => {
    expect(cols.length).toBe(50);
    ["ai_tech", "finance", "geopolitics", "frontier", "entertainment"].forEach((s, si) => {
      const mine = cols.filter((c) => c.sector === s);
      expect(mine.length).toBe(10);
      mine.forEach((c) => expect(Math.abs(c.x - bandX(si))).toBeLessThan(STEP / 2));
    });
  });

  it("gives each slot two lanes and rows from front to back", () => {
    const ai = cols.filter((c) => c.sector === "ai_tech");
    expect(ai[0].x).toBeLessThan(ai[1].x);
    expect(ai[0].z).toBe(ai[1].z);
    expect(ai[2].z).toBeLessThan(ai[0].z);
  });

  it("draws a topic as several thin columns in one slot's footprint", () => {
    const d = clone(loadDigest("2026-12-09"));
    d.sectors[1].top.slice(1, 8).forEach((s) => (s.topic = "finance-1"));
    d.sectors[1].topics = [{ id: "finance-1", label: "Fed", size: 7 }];
    const tc = layoutDay(buildModel(d)).filter((c) => c.slotId === "finance-1");
    expect(tc.length).toBe(7);
    expect(new Set(tc.map((c) => c.key)).size).toBe(7);
    tc.forEach((c) => expect(c.w).toBeLessThan(0.3));
    const xs = tc.map((c) => c.x), zs = tc.map((c) => c.z);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(0.78);
    expect(Math.max(...zs) - Math.min(...zs)).toBeLessThan(0.78);
  });

  it("draws at most seven columns for a big topic", () => {
    const d = clone(loadDigest("2026-12-09"));
    d.sectors[1].top = [...d.sectors[1].top, ...d.sectors[1].more.slice(0, 6)];
    d.sectors[1].top.slice(1, 13).forEach((s) => (s.topic = "finance-1"));
    d.sectors[1].topics = [{ id: "finance-1", label: "Fed", size: 12 }];
    expect(layoutDay(buildModel(d)).filter((c) => c.slotId === "finance-1").length).toBe(7);
  });

  it("is height-encoded: the loudest story is the tallest column", () => {
    const tallest = cols.reduce((p, c) => (c.h > p.h ? c : p));
    expect(tallest.storyId).toBe(dec9.loudest!.id);
  });
});

describe("planMorph", () => {
  it("on first load every column rises, tallest first", () => {
    const cols = layoutDay(dec9);
    const moves = planMorph(null, cols);
    expect(moves.every((m) => m.kind === "rise" && m.from === 0)).toBe(true);
    const first = moves.reduce((p, c) => (c.delay < p.delay ? c : p));
    expect(cols.find((c) => c.key === first.key)!.storyId).toBe(dec9.loudest!.id);
    expect(Math.max(...moves.map((m) => m.delay))).toBe(49 * 22);
  });

  it("between days, shared slots glide, ended ones sink and new ones rise", () => {
    const a = layoutDay(dec9), b = layoutDay(dec10);
    const moves = planMorph(a, b);
    const keysA = new Set(a.map((c) => c.key)), keysB = new Set(b.map((c) => c.key));
    for (const m of moves) {
      if (keysA.has(m.key) && keysB.has(m.key)) expect(m).toMatchObject({ kind: "glide", delay: 120, dur: 800 });
      else if (keysA.has(m.key)) expect(m).toMatchObject({ kind: "sink", to: 0, delay: 0, dur: 450 });
      else expect(m).toMatchObject({ kind: "rise", from: 0, delay: 380, dur: 650 });
    }
    expect(moves.length).toBe(new Set([...keysA, ...keysB]).size);
  });

  it("a glide carries the column from its old place to its new one", () => {
    const d = clone(loadDigest("2026-12-09"));
    d.sectors[1].top.slice(1, 4).forEach((s) => (s.topic = "finance-1"));
    d.sectors[1].topics = [{ id: "finance-1", label: "Fed", size: 3 }];
    const a = layoutDay(dec9), b = layoutDay(buildModel(d));
    const m = planMorph(a, b).find((x) => x.key === "finance-4")!;
    const pa = a.find((c) => c.key === "finance-4")!, pb = b.find((c) => c.key === "finance-4")!;
    expect(m.kind).toBe("glide");
    expect(pb.z).not.toBe(pa.z);
    expect(m).toMatchObject({ fx: pa.x, fz: pa.z, x: pb.x, z: pb.z });
  });

  it("rises and sinks stay where they stand", () => {
    const moves = planMorph(layoutDay(dec9), layoutDay(dec10));
    moves.filter((m) => m.kind !== "glide").forEach((m) => expect([m.fx, m.fz]).toEqual([m.x, m.z]));
  });

  it("a slot that turns into a topic sinks and its thin columns rise", () => {
    const d = clone(loadDigest("2026-12-09"));
    d.sectors[1].top.slice(1, 4).forEach((s) => (s.topic = "finance-1"));
    d.sectors[1].topics = [{ id: "finance-1", label: "Fed", size: 3 }];
    const moves = planMorph(layoutDay(dec9), layoutDay(buildModel(d)));
    expect(moves.find((m) => m.key === "finance-1")?.kind).toBe("sink");
    expect(moves.filter((m) => m.key.startsWith("finance-1:")).every((m) => m.kind === "rise")).toBe(true);
  });
});

describe("fitRadius", () => {
  const inFrame = (cols: ReturnType<typeof layoutDay>, aspect: number) => {
    const R = fitRadius(cols, aspect, CAMERA.fov, CAMERA.el, CAMERA.az);
    return sceneBounds(cols).every((p) => {
      const q = projectPoint(p, CAMERA.target, R, CAMERA.az, CAMERA.el, CAMERA.fov, aspect);
      return Math.abs(q.x) <= 1 && Math.abs(q.y) <= 1;
    });
  };

  it("fit keeps tallest column in frame: the archive's 28-outlet day", () => {
    expect(inFrame(layoutDay(buildModel(loadDigest("2026-12-08"))), 1240 / 540)).toBe(true);
  });

  it("fit keeps tallest column in frame: a day of single-outlet stories, on a phone", () => {
    const d = clone(loadDigest("2026-12-09"));
    d.sectors.forEach((s) => s.top.forEach((t) => (t.corroboration = 1)));
    expect(inFrame(layoutDay(buildModel(d)), 390 / 260)).toBe(true);
  });

  it("pulls the camera back for a taller day", () => {
    const quiet = clone(loadDigest("2026-12-09"));
    quiet.sectors.forEach((s) => s.top.forEach((t) => (t.corroboration = 1)));
    const a = 1240 / 540;
    expect(fitRadius(layoutDay(buildModel(loadDigest("2026-12-08"))), a, CAMERA.fov, CAMERA.el, CAMERA.az))
      .toBeGreaterThan(fitRadius(layoutDay(buildModel(quiet)), a, CAMERA.fov, CAMERA.el, CAMERA.az));
  });
});

describe("fitPoints", () => {
  it("is the search fitRadius runs over the day's bounds", () => {
    const cols = layoutDay(dec9);
    expect(fitPoints(sceneBounds(cols), 1.6, CAMERA.fov, CAMERA.el, CAMERA.az)).toBe(fitRadius(cols, 1.6, CAMERA.fov, CAMERA.el, CAMERA.az));
  });
});
