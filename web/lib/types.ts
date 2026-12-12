/* The digest as the pipeline writes it (README -> Data contract). */

export type RawLink = { source: string; url: string; title: string };

export type RawStory = {
  title: string;
  url: string;
  canonical_url?: string;
  source: string;
  feed?: string;
  tier?: number;
  sector: string;
  author?: string;
  published?: string | null;
  summary?: string;
  also_in?: string[];
  also_links?: RawLink[]; // absent before Dec 2026
  corroboration: number;
  topic?: string; // only on a topic's stories
  tags?: string[];
  score: number;
};

export type RawTopic = { id: string; label: string; size: number };

export type RawSector = {
  id: string;
  name: string;
  blurb: string;
  count: number;
  top: RawStory[];
  more: RawStory[];
  topics?: RawTopic[]; // absent before Dec 2026
};

export type RawMeta = {
  feeds_total?: number;
  feeds_ok?: number;
  failed_feeds?: { feed: string; error: string }[];
  items_fetched?: number;
  items_published?: number;
  commerce_filtered?: number;
  dedupe?: string;
};

export type Digest = {
  date: string;
  generated_at: string;
  window_hours?: number;
  sectors: RawSector[];
  meta?: RawMeta;
};

/* The day as the site uses it (lib/model.ts). Plain data: built on the server
   for the static page and in the browser when the day changes. */

export type SectorId = "ai_tech" | "finance" | "geopolitics" | "frontier" | "entertainment";

export type Outlet = { source: string; url: string; title: string };

export type Story = {
  id: string; // `${sector}-${index in top}`
  title: string;
  url: string; // "#" unless http(s)
  source: string;
  sector: SectorId;
  outlets: number; // raw corroboration
  score: number;
  published: string | null;
  summary: string;
  links: Outlet[]; // the story's own outlet first, then each other outlet once
  unlinked: string[]; // outlets counted (also_in) with no link kept
  topic: string | null;
  rank: number; // 1 = best score among shown stories; 0 = not shown (a "more" story)
  g: number; // 1 for rank 1, 0 for the last shown; 0 for "more" stories
};

export type Slot =
  | { kind: "story"; id: string; sector: SectorId; story: Story }
  | { kind: "topic"; id: string; sector: SectorId; label: string; stories: Story[] };

export type SectorModel = {
  id: SectorId;
  name: string;
  blurb: string;
  count: number;
  slots: Slot[];
  more: Story[];
};

export type DayMeta = {
  feedsOk: number;
  feedsTotal: number;
  fetched: number;
  commerce: number | null; // null on days from before the deal-page filter
  unique: number;
  published: number;
  shown: number;
  failedFeeds: string[];
};

export type DayModel = {
  date: string;
  generatedAt: string;
  sectors: SectorModel[];
  loudest: Story | null;
  loudestSlot: string | null; // id of the slot holding the loudest story
  meta: DayMeta;
};
