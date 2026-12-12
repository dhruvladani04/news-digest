/* Small text helpers shared by components. */
export const plural = (n: number, w: string) => `${n} ${n === 1 ? w : w.replace(/y$/, "ie") + "s"}`;
export const ord = (n: number) =>
  n + (["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0] || "th");
export const fmt = (n: number) => Number(n || 0).toLocaleString("en-GB");

/** "3 h before the build" from a story's published time and the digest's build time. */
export function ago(published: string | null, generatedAt: string): string {
  const t = Date.parse(published ?? "");
  const built = Date.parse(generatedAt.replace(/(\.\d{3})\d+/, "$1"));
  if (!t || !built) return "";
  const h = Math.round((built - t) / 3600000);
  if (h < 1) return "under an hour before the build";
  return h < 24 ? `${h} h before the build` : `${Math.round(h / 24)} d before the build`;
}

/** "17:11" from the digest's ISO build time (IST). */
export const builtAt = (generatedAt: string) => (generatedAt.match(/T(\d\d:\d\d)/) ?? [])[1] ?? "";
