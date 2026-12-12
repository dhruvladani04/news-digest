import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const latest: string = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "data", "index.json"), "utf-8")).latest;
const pretty = (d: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)).replace(",", "");

function watchErrors(page: import("@playwright/test").Page) {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

test("the home page shows the latest day", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/new/");
  await expect(page.locator("h1")).toHaveText(pretty(latest));
  expect(errors).toEqual([]);
});

test("each day has its own page", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/new/2026-12-09/");
  await expect(page.locator("h1")).toHaveText("Wednesday 9 December");
  await expect(page.getByText("Trump aide Natalie Harp emailed Fed officials to demand rate cut").first()).toBeVisible();
  expect(errors).toEqual([]);
});
