// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { loadDigest } from "@/lib/data";
import { buildModel } from "@/lib/model";
import type { Digest, Slot, Story } from "@/lib/types";
import StoryRow from "./StoryRow";
import TopicRow from "./TopicRow";

const digest = (): Digest => JSON.parse(JSON.stringify(loadDigest("2026-12-09")));
const noop = () => {};
const html = (el: React.ReactElement) => {
  const div = document.createElement("div");
  div.innerHTML = renderToStaticMarkup(el);
  return div;
};

describe("StoryRow", () => {
  it("renders an unsafe link inert: no target, no navigation", () => {
    const d = digest();
    d.sectors[0].top[0].url = "javascript:alert(1)";
    const slot = buildModel(d).sectors[0].slots[0] as Extract<Slot, { kind: "story" }>;
    const a = html(<StoryRow story={slot.story} slotId={slot.id} generatedAt="" read={false} onOpen={noop} />).querySelector("a.hl")!;
    expect(a.getAttribute("href")).toBe("#");
    expect(a.hasAttribute("target")).toBe(false);
    expect(a.getAttribute("aria-disabled")).toBe("true");
  });

  it("names the outlet count and a high rank in the meter's label", () => {
    const m = buildModel(digest());
    const top = m.sectors.flatMap((s) => s.slots).map((s) => (s.kind === "story" ? s.story : null))
      .find((s): s is Story => !!s && s.rank === 2 && s.links.length > 1)!;
    const b = html(<StoryRow story={top} slotId={top.id} generatedAt="" read={false} onOpen={noop} />).querySelector("button.meter")!;
    expect(b.getAttribute("aria-label")).toBe(`${top.outlets} outlets ran this, ranks 2nd today; choose one`);
  });

  it("tells each row which slot it belongs to", () => {
    const s = buildModel(digest()).sectors[0].slots[3] as Extract<Slot, { kind: "story" }>;
    const row = html(<StoryRow story={s.story} slotId={s.id} generatedAt="" read={false} onOpen={noop} />).querySelector("article")!;
    expect(row.dataset.slotId).toBe(s.id);
  });
});

describe("TopicRow", () => {
  it("gives the topic and its stories distinct ids", () => {
    const d = digest();
    d.sectors[1].top.slice(1, 4).forEach((s) => (s.topic = "finance-1"));
    d.sectors[1].topics = [{ id: "finance-1", label: "Fed", size: 3 }];
    const slot = buildModel(d).sectors[1].slots[1] as Extract<Slot, { kind: "topic" }>;
    const root = html(<TopicRow slot={slot} generatedAt="" read={new Set()} onOpen={noop} />);
    const ids = [...root.querySelectorAll("[id]")].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(root.querySelector(`#st-${slot.stories[0].id}`)?.tagName).toBe("ARTICLE");
    expect([...root.querySelectorAll("article")].every((a) => (a as HTMLElement).dataset.slotId === slot.id)).toBe(true);
  });
});
