/* Digest -> DayModel. Isomorphic: no Node or browser APIs. */
import { SECTOR_IDS, SECTOR_SHORT, safeUrl } from "./encoding";
import type { DayModel, Digest, Outlet, RawStory, SectorId, SectorModel, Slot, Story } from "./types";

const plural = (n: number, w: string) => `${n} ${n === 1 ? w : w.replace(/y$/, "ie") + "s"}`;
const known = (id: string): id is SectorId => SECTOR_IDS.includes(id as SectorId);
const andList = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

function links(r: RawStory): Outlet[] {
  const out: Outlet[] = [{ source: r.source, url: safeUrl(r.url), title: r.title }];
  const seen = new Set([r.url]);
  for (const l of r.also_links ?? []) {
    if (!l?.url || seen.has(l.url)) continue;
    seen.add(l.url);
    out.push({ source: l.source, url: safeUrl(l.url), title: l.title || r.title });
  }
  return out;
}

/** Outlets counted in also_in that have no link to offer. */
function unlinked(r: RawStory, have: Outlet[]): string[] {
  const named = new Set(have.map((l) => l.source));
  return [...new Set(r.also_in ?? [])].filter((n) => !named.has(n));
}

function story(r: RawStory, sector: SectorId, id: string): Story {
  const ls = links(r);
  return {
    id,
    title: r.title,
    url: safeUrl(r.url),
    source: r.source,
    sector,
    outlets: Math.max(1, r.corroboration ?? 1),
    score: r.score ?? 0,
    published: r.published ?? null,
    summary: r.summary ?? "",
    links: ls,
    unlinked: unlinked(r, ls),
    topic: r.topic ?? null,
    rank: 0,
    g: 0,
  };
}

/** Stories of a slot, in order. */
export const slotStories = (s: Slot): Story[] => (s.kind === "story" ? [s.story] : s.stories);

/** Every shown story, in slot order. */
export const allStories = (m: DayModel): Story[] => m.sectors.flatMap((s) => s.slots.flatMap(slotStories));

/** Top outlet count of a slot (a topic counts as its best story). */
export const slotOutlets = (s: Slot) => Math.max(...slotStories(s).map((x) => x.outlets));

const SLOTS = 10;

export function buildModel(d: Digest): DayModel {
  const unknown = d.sectors.filter((s) => !known(s.id)).map((s) => s.id);
  if (unknown.length) console.warn(`Digest ${d.date}: skipping unknown sectors ${unknown.join(", ")}`);
  const sectors: SectorModel[] = d.sectors.filter((s) => known(s.id)).map((raw) => {
    const id = raw.id as SectorId;
    const labels = new Map((raw.topics ?? []).map((t) => [t.id, t.label]));
    const slots: Slot[] = [];
    const topicSlot = new Map<string, Extract<Slot, { kind: "topic" }>>();
    raw.top.forEach((r, i) => {
      const s = story(r, id, `${id}-${i}`);
      const label = s.topic ? labels.get(s.topic) : undefined;
      if (s.topic && label !== undefined) {
        const open = topicSlot.get(s.topic);
        if (open) return void open.stories.push(s);
        const slot = { kind: "topic" as const, id: s.id, sector: id, label, stories: [s] };
        topicSlot.set(s.topic, slot);
        slots.push(slot);
      } else {
        slots.push({ kind: "story", id: s.id, sector: id, story: s });
      }
    });
    return {
      id,
      name: raw.name,
      blurb: raw.blurb,
      count: raw.count ?? 0,
      slots: slots.slice(0, SLOTS),
      more: (raw.more ?? []).map((r, i) => story(r, id, `${id}-m${i}`)),
    };
  });

  const m: DayModel = {
    date: d.date,
    generatedAt: d.generated_at,
    sectors,
    loudest: null,
    loudestSlot: null,
    meta: {
      feedsOk: d.meta?.feeds_ok ?? 0,
      feedsTotal: d.meta?.feeds_total ?? 0,
      fetched: d.meta?.items_fetched ?? 0,
      commerce: d.meta?.commerce_filtered ?? null,
      unique: sectors.reduce((n, s) => n + s.count, 0),
      published: d.meta?.items_published ?? 0,
      shown: 0,
      failedFeeds: (d.meta?.failed_feeds ?? []).map((f) => f.feed),
    },
  };

  const all = allStories(m);
  const byScore = [...all].sort((a, b) => b.score - a.score);
  byScore.forEach((s, i) => {
    s.rank = i + 1;
    s.g = all.length > 1 ? 1 - i / (all.length - 1) : 1;
  });
  m.meta.shown = all.length;
  m.loudest = all.reduce<Story | null>(
    (p, c) => (!p || c.outlets > p.outlets || (c.outlets === p.outlets && c.score > p.score) ? c : p),
    null,
  );
  m.loudestSlot = m.loudest
    ? m.sectors.flatMap((s) => s.slots).find((sl) => slotStories(sl).some((x) => x.id === m.loudest!.id))!.id
    : null;
  return m;
}

/** The sentence under the date: what stands out about the day. */
export function finding(m: DayModel): string {
  if (!m.loudest) return "No stories were published for this day.";
  let f = `The loudest story reached ${plural(m.loudest.outlets, "outlet")}, in ${SECTOR_SHORT[m.loudest.sector]}.`;
  const quiet = m.sectors.filter((s) => s.slots.length > 0 && s.slots.every((sl) => slotOutlets(sl) <= 1));
  if (quiet.length) f += ` Every ${andList(quiet.map((s) => SECTOR_SHORT[s.id]))} story came from a single outlet.`;
  return f;
}
