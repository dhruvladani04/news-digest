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
