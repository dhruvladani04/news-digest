import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

test.use({ reducedMotion: "reduce" });

const dec8 = () => JSON.parse(readFileSync(path.resolve(__dirname, "../../data/2026-12-08.json"), "utf8"));
const errors: string[] = [];

async function mark(page: Page) {
  await page.evaluate(() => { (window as unknown as { __marker: number }).__marker = 42; });
}
const marker = (page: Page) => page.evaluate(() => (window as unknown as { __marker?: number }).__marker);

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1240, height: 900 });
});

test("the previous-day button changes day in place, with a real URL, and Back returns", async ({ page }) => {
  await page.goto("/new/2026-12-10/");
  await mark(page);
  await page.locator("#prev").click();
  await expect(page).toHaveURL(/\/new\/2026-12-09\/$/);
  await expect(page.locator("h1#day")).toHaveText("Wednesday 9 December");
  await expect(page.locator('.row[data-slot-id="finance-0"] h3')).toHaveText("Trump aide Natalie Harp emailed Fed officials to demand rate cut");
  await expect(page).toHaveTitle(/9 December 2026/);
  expect(await marker(page)).toBe(42);
  await page.goBack();
  await expect(page).toHaveURL(/\/new\/2026-12-10\/$/);
  await expect(page.locator("h1#day")).toHaveText("Thursday 10 December");
  expect(await marker(page)).toBe(42);
  expect(errors).toEqual([]);
});

test("a slow Back answer does not override a later Forward", async ({ page }) => {
  await page.goto("/new/2026-12-10/");
  await page.locator("#prev").click();
  await expect(page.locator("h1#day")).toHaveText("Wednesday 9 December");
  await page.route("**/data/2026-12-10.json", async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.continue(); });
  await page.goBack();
  await expect(page).toHaveURL(/\/new\/2026-12-10\/$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/new\/2026-12-09\/$/);
  await page.waitForTimeout(2500);
  await expect(page.locator("h1#day")).toHaveText("Wednesday 9 December");
  await expect(page).toHaveURL(/\/new\/2026-12-09\/$/);
});

test("arrow keys change day: left is older, right is newer", async ({ page }) => {
  await page.goto("/new/2026-12-10/");
  await mark(page);
  await page.locator("h1#day").click();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("h1#day")).toHaveText("Wednesday 9 December");
  await expect(page).toHaveURL(/\/new\/2026-12-09\/$/);
  await page.waitForTimeout(750);
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("h1#day")).toHaveText("Tuesday 8 December");
  await page.waitForTimeout(750);
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("h1#day")).toHaveText("Wednesday 9 December");
  await expect(page).toHaveURL(/\/new\/2026-12-09\/$/);
  expect(await marker(page)).toBe(42);
});

test("a day that fails to load says so and stays on the current day", async ({ page }) => {
  await page.route("**/data/2026-12-08.json", (r) => r.fulfill({ status: 404, body: "" }));
  await page.goto("/new/2026-12-09/");
  await page.locator("#prev").click();
  await expect(page.locator(".mast [role=alert]")).toHaveText("Couldn't load 8 December");
  await expect(page).toHaveURL(/\/new\/2026-12-09\/$/);
  await expect(page.locator("h1#day")).toHaveText("Wednesday 9 December");
});

test("a day with an empty sector draws it empty and says so", async ({ page }) => {
  const d = dec8();
  const fr = d.sectors.find((s: { id: string }) => s.id === "frontier");
  fr.top = []; fr.more = []; fr.count = 0;
  await page.route("**/data/2026-12-08.json", (r) => r.fulfill({ json: d }));
  await page.goto("/new/2026-12-09/");
  await page.locator("#prev").click();
  await expect(page.locator("h1#day")).toHaveText("Tuesday 8 December");
  await expect(page.locator("#sec-frontier .empty")).toHaveText("No Startups, Science & Energy stories in this digest.");
  await expect(page.locator('.row[data-slot-id^="frontier-"]')).toHaveCount(0);
  await expect(page.locator(".rail a", { hasText: "Frontier" })).toContainText("none");
  expect(errors).toEqual([]);
});

test("Show in list opens the topic holding the loudest story and flashes its row", async ({ page }) => {
  const d = dec8();
  const en = d.sectors.find((s: { id: string }) => s.id === "entertainment");
  en.top.slice(0, 3).forEach((s: { topic?: string }) => { s.topic = "en-sim"; });
  en.topics = [{ id: "en-sim", label: "The Simpsons film", size: 3 }];
  await page.route("**/data/2026-12-08.json", (r) => r.fulfill({ json: d }));
  await page.goto("/new/2026-12-09/");
  await page.locator("#prev").click();
  await expect(page.locator("h1#day")).toHaveText("Tuesday 8 December");
  await page.locator("#probe button", { hasText: "Show in list" }).click();
  const row = page.locator("#st-entertainment-0");
  await expect(row).toBeVisible();
  await expect(row).toBeInViewport();
  await expect(row).toHaveClass(/flash/);
  await expect(page.locator('.topic[data-slot-id="entertainment-0"] .topic-toggle')).toHaveAttribute("aria-expanded", "true");
});
