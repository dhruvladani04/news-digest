/* Runs Vitest from one spelling of the project path. On Windows a shell whose
   working directory starts "c:\" (lower case) makes Node load vitest twice,
   once per spelling, and every suite fails with "Cannot read properties of
   undefined (reading 'config')". Upper-casing the drive letter avoids it. */
import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const cwd = process.cwd().replace(/^[a-z]:/, (d) => d.toUpperCase());
for (const d of ["node_modules/.vite", "node_modules/.vite-temp"]) rmSync(path.join(cwd, d), { recursive: true, force: true });
const cli = path.join(path.dirname(createRequire(path.join(cwd, "package.json")).resolve("vitest/package.json")), "vitest.mjs");
const r = spawnSync(process.execPath, [cli, "run", ...process.argv.slice(2)], { cwd, stdio: "inherit" });
process.exit(r.status ?? 1);
