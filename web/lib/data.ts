/* Build-time access to the archive in ../data (server only: uses fs). */
import fs from "node:fs";
import path from "node:path";
import type { Digest } from "./types";

const dataDir = () => process.env.DATA_DIR ?? path.join(process.cwd(), "..", "data");

/** Every archived date, newest first. */
export function listDates(): string[] {
  const index = JSON.parse(fs.readFileSync(path.join(dataDir(), "index.json"), "utf-8"));
  return [...(index.dates as string[])].sort().reverse();
}

export function loadDigest(date: string): Digest {
  const file = path.join(dataDir(), `${date}.json`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !fs.existsSync(file)) {
    throw new Error(`No digest for ${date} in ${dataDir()}`);
  }
  return JSON.parse(fs.readFileSync(file, "utf-8")) as Digest;
}
