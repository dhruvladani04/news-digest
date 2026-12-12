import { describe, expect, it } from "vitest";
import { loadDigest } from "./data";
import { buildModel } from "./model";
import { hitSlot, skyGeom, skylineBars } from "./skyline";
import type { Digest } from "./types";

const dec9 = buildModel(loadDigest("2026-12-09"));
const W = 1000, H = 300;

describe("skylineBars", () => {
  const bars = skylineBars(dec9, W, H, true);

  it("draws one bar per shown story", () => {
    expect(bars.length).toBe(50);
  });

  it("keeps each sector's bars inside its block", () => {
    const { gap, gw } = skyGeom(W);
    dec9.sectors.forEach((s, si) => {
      const left = si * (gw + gap), right = left + gw;
      bars.filter((b) => b.slotId.startsWith(s.id + "-")).forEach((b) => {
        expect(b.x).toBeGreaterThanOrEqual(left);
        expect(b.x + b.w).toBeLessThanOrEqual(right + 0.001);
      });
    });
  });

  it("makes the loudest story the tallest bar and marks it", () => {
    const tallest = bars.reduce((p, c) => (c.h > p.h ? c : p));
    expect(tallest.storyId).toBe(dec9.loudest!.id);
    expect(bars.filter((b) => b.peak).map((b) => b.storyId)).toEqual([dec9.loudest!.id]);
  });

  it("does not stretch a quiet day to full height", () => {
    const quiet: Digest = JSON.parse(JSON.stringify(loadDigest("2026-12-09")));
    quiet.sectors.forEach((s) => s.top.forEach((t) => (t.corroboration = 1)));
    const qb = skylineBars(buildModel(quiet), W, H, true);
    const full = H - 26 - 34;
    expect(Math.max(...qb.map((b) => b.h))).toBeLessThan(full * 0.25);
  });

  it("splits a topic's slot between its stories", () => {
    const d: Digest = JSON.parse(JSON.stringify(loadDigest("2026-12-09")));
    d.sectors[1].top.slice(1, 4).forEach((s) => (s.topic = "finance-1"));
    d.sectors[1].topics = [{ id: "finance-1", label: "Fed", size: 3 }];
    const m = buildModel(d);
    const tb = skylineBars(m, W, H, true).filter((b) => b.slotId === "finance-1");
    expect(tb.length).toBe(3);
    const sw0 = skyGeom(W).gw / 10;
    expect(Math.max(...tb.map((b) => b.x + b.w)) - Math.min(...tb.map((b) => b.x))).toBeLessThanOrEqual(sw0);
  });

  it("draws nothing for a sector with no stories", () => {
    const d: Digest = JSON.parse(JSON.stringify(loadDigest("2026-12-09")));
    d.sectors[3].top = [];
    const b = skylineBars(buildModel(d), W, H, true);
    expect(b.length).toBe(40);
    expect(b.some((x) => x.slotId.startsWith("frontier"))).toBe(false);
  });
});

describe("hitSlot", () => {
  const { gap, gw } = skyGeom(W);
  it("finds the slot under a point", () => {
    expect(hitSlot(dec9, W, gw / 20)).toBe("ai_tech-0");
    expect(hitSlot(dec9, W, gw + gap + (gw / 10) * 2.5)).toBe("finance-2");
  });
  it("returns nothing in the gap between blocks", () => {
    expect(hitSlot(dec9, W, gw + gap / 2)).toBeNull();
  });
  it("returns nothing over an empty sector", () => {
    const d: Digest = JSON.parse(JSON.stringify(loadDigest("2026-12-09")));
    d.sectors[3].top = [];
    expect(hitSlot(buildModel(d), W, 3 * (gw + gap) + gw / 2)).toBeNull();
  });
});
