import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { listDates, loadDigest } from "./data";

const latest = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "data", "index.json"), "utf-8")).latest;

describe("listDates", () => {
  it("lists archive dates newest first", () => {
    const dates = listDates();
    expect(dates[0]).toBe(latest);
    expect(dates).toContain("2026-08-06");
    expect([...dates].sort().reverse()).toEqual(dates);
  });
});

describe("loadDigest", () => {
  it("reads a day's digest with its five sectors in order", () => {
    expect(loadDigest("2026-12-09").sectors.map((s) => s.id)).toEqual([
      "ai_tech",
      "finance",
      "geopolitics",
      "frontier",
      "entertainment",
    ]);
  });

  it("names the missing date when a digest does not exist", () => {
    expect(() => loadDigest("1999-01-01")).toThrow(/1999-01-01/);
  });
});
