/* "How it works": the day's own numbers, from feeds to landscape. Days from
   before the deal-page filter (no commerce_filtered) skip that step. */
import type { DayModel } from "./types";

export function funnel(m: DayModel): { label: string; value: number }[] {
  const t = m.meta;
  return [
    { label: "Headlines fetched from the feeds", value: t.fetched },
    ...(t.commerce === null ? [] : [{ label: "Left after dropping shop and deal pages", value: t.fetched - t.commerce }]),
    { label: "Distinct stories once duplicates are grouped", value: t.unique },
    { label: "Published in the digest", value: t.published },
    { label: "Drawn on the landscape", value: t.shown },
  ];
}
