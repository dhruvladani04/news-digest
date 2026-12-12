/* Loading another day in the browser, for day changes without a reload. */
import { DATA_URL } from "./data-url";
import { buildModel } from "./model";
import type { DayModel, Digest } from "./types";

/** The day's model, from `${DATA_URL}/${date}.json`. Rejects with an Error naming the date. */
export async function fetchModel(date: string, f: typeof fetch = fetch): Promise<DayModel> {
  let res: Response;
  try {
    res = await f(`${DATA_URL}/${date}.json`);
  } catch {
    throw new Error(`Couldn't load ${date}: the network request failed`);
  }
  if (!res.ok) throw new Error(`Couldn't load ${date}: HTTP ${res.status}`);
  let d: Digest;
  try {
    d = (await res.json()) as Digest;
  } catch {
    throw new Error(`Couldn't load ${date}: not a digest`);
  }
  if (!d || !Array.isArray(d.sectors)) throw new Error(`Couldn't load ${date}: not a digest`);
  return buildModel(d);
}

/** The day `step` away in a newest-first list: +1 is older, -1 is newer. */
export function neighbour(dates: string[], date: string, step: -1 | 1): string | null {
  const i = dates.indexOf(date);
  if (i < 0) return null;
  return dates[i + step] ?? null;
}
