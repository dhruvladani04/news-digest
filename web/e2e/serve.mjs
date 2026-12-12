// Serves the built site the way Netlify does: web/out at /new/, the repo's
// data/ at /data/, public/share at /share/. Everything else is a 404.
// Usage: node e2e/serve.mjs <port>
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.join(here, "..");
const repo = path.join(web, "..");
const roots = [
  ["/new/", path.join(web, "out")],
  ["/data/", process.env.DATA_DIR ?? path.join(repo, "data")],
  ["/share/", path.join(repo, "public", "share")],
];
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2",
  ".ico": "image/x-icon", ".txt": "text/plain" };

function resolve(urlPath) {
  for (const [prefix, dir] of roots) {
    if (!urlPath.startsWith(prefix)) continue;
    let rel;
    try { rel = decodeURIComponent(urlPath.slice(prefix.length)); } catch { return null; }
    let file = path.join(dir, rel);
    if (path.relative(dir, file).startsWith("..")) return null;
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    return fs.existsSync(file) ? file : null;
  }
  return null;
}

const port = Number(process.argv[2] ?? 4321);
http.createServer((req, res) => {
  const urlPath = new URL(req.url, "http://x").pathname;
  if (urlPath === "/new") { res.writeHead(301, { Location: "/new/" }); return res.end(); }
  const file = resolve(urlPath);
  if (!file) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("Not found"); }
  res.writeHead(200, { "Content-Type": types[path.extname(file)] ?? "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
}).listen(port, "127.0.0.1", () => console.log(`serving on http://127.0.0.1:${port}/new/`));
