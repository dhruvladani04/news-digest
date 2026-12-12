/* The landscape's two channels and its sector colours (spec -> The landscape). */
import type { SectorId } from "./types";

export const SECTOR_IDS: SectorId[] = ["ai_tech", "finance", "geopolitics", "frontier", "entertainment"];

export const SECTOR_COLOR: Record<SectorId, string> = {
  ai_tech: "#3D7BFF",
  finance: "#00C48C",
  geopolitics: "#FF5A3C",
  frontier: "#A45CFF",
  entertainment: "#FF3D8B",
};
export const LID_COLOR = "#FFE7B0";

export const SECTOR_SHORT: Record<SectorId, string> = {
  ai_tech: "AI & Tech", finance: "Finance", geopolitics: "Geopolitics", frontier: "Frontier", entertainment: "Entertainment",
};
export const SECTOR_TINY: Record<SectorId, string> = {
  ai_tech: "AI", finance: "Finance", geopolitics: "Geo.", frontier: "Frontier", entertainment: "Ent.",
};

/** Column height: how many outlets ran the story, log scale. */
export const heightOf = (outlets: number) => 0.42 + 1.15 * Math.log2(Math.max(1, outlets));

/** Lid glow from rank position g (1 = best): smoothstep between 0.4 and 0.9. */
export function glowOf(g: number) {
  const l = Math.max(0, Math.min(1, (g - 0.4) / 0.5));
  return l * l * (3 - 2 * l);
}

export const safeUrl = (u: string | undefined | null) => (/^https?:\/\//i.test(u ?? "") ? (u as string) : "#");
