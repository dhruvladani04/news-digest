import { describe, expect, it } from "vitest";
import { loadDigest } from "./data";
import { buildModel } from "./model";
import { funnel } from "./how";

describe("funnel", () => {
  it("follows 9 December from feeds to landscape", () => {
    const f = funnel(buildModel(loadDigest("2026-12-09")));
    expect(f.map((r) => r.value)).toEqual([1077, 1066, 855, 175, 50]);
    expect(f.map((r) => r.label)).toEqual([
      "Headlines fetched from the feeds",
      "Left after dropping shop and deal pages",
      "Distinct stories once duplicates are grouped",
      "Published in the digest",
      "Drawn on the landscape",
    ]);
  });

  it("leaves out the deal-page step on days from before that filter existed", () => {
    const f = funnel(buildModel(loadDigest("2026-08-06")));
    expect(f.map((r) => r.label)).toEqual([
      "Headlines fetched from the feeds",
      "Distinct stories once duplicates are grouped",
      "Published in the digest",
      "Drawn on the landscape",
    ]);
  });

  it("never goes up from one stage to the next on any day this week", () => {
    for (const d of ["2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-10"]) {
      const v = funnel(buildModel(loadDigest(d))).map((r) => r.value);
      v.slice(1).forEach((x, i) => expect(x, `${d} stage ${i + 1}`).toBeLessThanOrEqual(v[i]));
    }
  });
});
