import type { NextConfig } from "next";

/* The site is served at /new/ beside the current dashboard. To move it to the
   root, set this to "" (see README -> New site). */
export const BASE_PATH = "/new";

const nextConfig: NextConfig = {
  output: "export", // static files only; Netlify serves them
  basePath: BASE_PATH,
  trailingSlash: true, // /new/2026-12-09/ -> 2026-12-09/index.html
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_BASE_PATH: BASE_PATH }, // for absolute share links
  // cacheComponents and partialPrefetching are not supported with static export
};

export default nextConfig;
