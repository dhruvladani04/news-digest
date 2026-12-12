import { describe, expect, it } from "vitest";
import { loadDigest } from "./data";
import { buildModel } from "./model";
import { moveSelection } from "./nav";

const dec9 = buildModel(loadDigest("2026-12-09"));

describe("moveSelection", () => {
  it("with nothing selected starts at the loudest story", () => {
    const id = moveSelection(dec9, null, "ArrowRight");
    expect(id).toBe(dec9.loudestSlot);
    expect(id).toMatch(/^entertainment-/);
  });

  it("ArrowRight from a geopolitics lane-1 slot lands on frontier lane 0 in the same row", () => {
    expect(moveSelection(dec9, "geopolitics-3", "ArrowRight")).toBe("frontier-2");
  });

  it("ArrowLeft from lane 1 goes to lane 0 of the same sector and row", () => {
    expect(moveSelection(dec9, "finance-5", "ArrowLeft")).toBe("finance-4");
  });

  it("ArrowUp moves back a row (up on screen) in the same lane; ArrowDown comes forward", () => {
    expect(moveSelection(dec9, "ai_tech-0", "ArrowUp")).toBe("ai_tech-2");
    expect(moveSelection(dec9, "ai_tech-2", "ArrowDown")).toBe("ai_tech-0");
  });

  it("stays put at an edge", () => {
    expect(moveSelection(dec9, "ai_tech-0", "ArrowLeft")).toBe("ai_tech-0");
    expect(moveSelection(dec9, "ai_tech-0", "ArrowDown")).toBe("ai_tech-0");
  });

  it("Home is the first AI slot, End the last Entertainment slot", () => {
    expect(moveSelection(dec9, "finance-3", "Home")).toBe("ai_tech-0");
    expect(moveSelection(dec9, "finance-3", "End")).toBe("entertainment-9");
  });

  it("skips an empty sector", () => {
    const d = loadDigest("2026-12-09");
    const fr = d.sectors.find((s) => s.id === "frontier")!;
    fr.top = []; fr.more = [];
    expect(moveSelection(buildModel(d), "geopolitics-1", "ArrowRight")).toBe("entertainment-0");
  });

  it("a selection that is not on this day starts from the loudest", () => {
    expect(moveSelection(dec9, "gone-7", "ArrowLeft")).toBe(dec9.loudestSlot);
  });
});
