import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fetchModel, neighbour } from "./fetch-day";

const dec9 = readFileSync(path.resolve(__dirname, "../../data/2026-12-09.json"), "utf8");
const stub = (status: number, body = ""): typeof fetch =>
  (async (url: RequestInfo | URL) => {
    stub.last = String(url);
    return new Response(body, { status });
  }) as typeof fetch;
stub.last = "";

describe("fetchModel", () => {
  it("fetches the day's digest and builds its model", async () => {
    const m = await fetchModel("2026-12-09", stub(200, dec9));
    expect(m.date).toBe("2026-12-09");
    expect(m.sectors.length).toBe(5);
    expect(stub.last).toMatch(/\/2026-12-09\.json$/);
  });

  it("rejects with an error naming the date when the digest is missing", async () => {
    await expect(fetchModel("2026-12-08", stub(404))).rejects.toThrow(/2026-12-08/);
  });

  it("rejects naming the date when the body is not a digest", async () => {
    await expect(fetchModel("2026-12-08", stub(200, "<html>"))).rejects.toThrow(/2026-12-08/);
  });
});

describe("neighbour", () => {
  const dates = ["2026-12-10", "2026-12-09", "2026-12-08"];
  it("has nothing newer than the newest day", () => expect(neighbour(dates, "2026-12-10", -1)).toBeNull());
  it("steps to the next older day with +1", () => expect(neighbour(dates, "2026-12-10", 1)).toBe("2026-12-09"));
  it("steps to the next newer day with -1", () => expect(neighbour(dates, "2026-12-09", -1)).toBe("2026-12-10"));
  it("has nothing older than the oldest day", () => expect(neighbour(dates, "2026-12-08", 1)).toBeNull());
  it("has no neighbour for an unknown day", () => expect(neighbour(dates, "2025-01-01", 1)).toBeNull());
});
