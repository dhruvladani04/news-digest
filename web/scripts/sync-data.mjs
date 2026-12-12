// For `npm run dev`: copies ../data/*.json into public/data so the dev server
// can serve digests at /new/data/ (on Netlify they live at /data/).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const web = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const from = path.join(web, "..", "data");
const to = path.join(web, "public", "data");
fs.mkdirSync(to, { recursive: true });
const files = fs.readdirSync(from).filter((f) => f.endsWith(".json"));
for (const f of files) fs.copyFileSync(path.join(from, f), path.join(to, f));
console.log(`copied ${files.length} digests to public/data`);
