/* Link previews for a day's page: its title, the finding, and the share
   picture share/build.mjs draws for it (README -> Sharing). */
import type { Metadata } from "next";
import { pageTitle } from "./format";
import { finding } from "./model";
import type { DayModel } from "./types";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export function dayMetadata(m: DayModel): Metadata {
  const title = pageTitle(m.date);
  const description = finding(m);
  const image = { url: `/share/${m.date}.png`, width: 1200, height: 630, alt: `The news landscape for ${title.replace("Daily Digest for ", "")}` };
  return {
    title,
    description,
    openGraph: { type: "article", siteName: "Daily Digest", title, description, url: `${BASE_PATH}/${m.date}/`, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}
