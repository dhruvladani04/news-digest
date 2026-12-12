import { expect, test, type Page } from "@playwright/test";

// the scene runs (software WebGL) so the camera can be checked; reduced motion makes flights instant
test.use({
  launchOptions: { args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] },
  reducedMotion: "reduce",
});

// software WebGL renders a few frames a second; these tests wait on it
test.describe.configure({ timeout: 90_000 });

const events: string[] = [];
const pk = (page: Page) => page.locator("#probe .pk");
const labels = (page: Page) => page.evaluate(() => JSON.stringify(window.__landscape!.labels()));

test.beforeEach(async ({ page }) => {
  events.length = 0;
  page.on("console", (m) => { if (m.text().startsWith("[track]")) events.push(m.text()); });
  await page.addInitScript(() => localStorage.setItem("digestTrackDebug", "1"));
  await page.setViewportSize({ width: 1240, height: 900 });
  await page.goto("/new/2026-12-09/");
  await page.waitForFunction(() => !!window.__landscape && window.__landscape.labels().length > 0);
  // the briefing's timers from here on are the test's to run: time stands still until runFor
  await page.clock.install({ time: new Date("2026-12-12T08:00:00Z") });
  await page.clock.pauseAt(new Date("2026-12-12T08:10:00Z")); // ahead of any slow start-up
});

test("Play the briefing visits the five biggest stories, eight seconds each", async ({ page }) => {
  await page.locator("#play").click();
  await expect(pk(page)).toHaveText("Briefing, story 1 of 5, Entertainment");
  await expect(page.locator("#probe h2")).toContainText("Matt Reeves");
  await expect(page.locator("#play")).toHaveText("Stop the briefing");
  await expect(page.locator("#probe .prog i")).toHaveCount(5);
  await page.clock.runFor(8000);
  await expect(pk(page)).toContainText("story 2 of 5");
});

test("Pause holds the stop, Resume and Next move on", async ({ page }) => {
  await page.locator("#play").click();
  await page.locator("#probe button", { hasText: "Pause" }).click();
  await expect(page.locator("#probe")).toHaveClass(/paused/);
  await page.clock.runFor(30000);
  await expect(pk(page)).toContainText("story 1 of 5");
  await page.locator("#probe button", { hasText: "Resume" }).click();
  await page.clock.runFor(8000);
  await expect(pk(page)).toContainText("story 2 of 5");
  await page.locator("#probe button", { hasText: "Next story" }).click();
  await expect(pk(page)).toContainText("story 3 of 5");
});

test("Stop ends the briefing and the camera returns home", async ({ page }) => {
  const home = await labels(page);
  await page.locator("#play").click();
  await expect.poll(() => labels(page)).not.toBe(home);
  await page.locator("#probe button", { hasText: "Stop" }).click();
  await expect(pk(page)).toHaveText("Loudest today in Entertainment");
  await expect(page.locator("#play")).toHaveText("Play the briefing");
  await expect.poll(() => labels(page)).toBe(home);
  expect(events.some((e) => e.includes("briefing_stop"))).toBe(true);
});

test("stopping or finishing from the probe's buttons puts focus on the Play button", async ({ page }) => {
  await page.locator("#play").click();
  await page.locator("#probe button", { hasText: "Stop" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#play")).toBeFocused();
  await page.keyboard.press("Enter"); // starts it again
  for (let k = 2; k <= 5; k++) await page.locator("#probe button", { hasText: "Next story" }).click();
  await page.locator("#probe button", { hasText: "Finish" }).focus();
  await page.keyboard.press("Enter");
  await expect(pk(page)).toHaveText("Loudest today in Entertainment");
  await expect(page.locator("#play")).toBeFocused();
});

test("P starts the briefing and Escape ends it", async ({ page }) => {
  await page.locator("h1#day").click();
  await page.keyboard.press("p");
  await expect(pk(page)).toContainText("story 1 of 5");
  await page.keyboard.press("Escape");
  await expect(pk(page)).toHaveText("Loudest today in Entertainment");
});

test("finishing all five stops counts briefing_complete", async ({ page }) => {
  await page.locator("#play").click();
  for (let k = 2; k <= 5; k++) {
    await page.clock.runFor(8000);
    await expect(pk(page)).toContainText(`story ${k} of 5`);
  }
  await expect(page.locator("#probe button", { hasText: "Finish" })).toBeVisible();
  await page.clock.runFor(8000);
  await expect(pk(page)).toHaveText("Loudest today in Entertainment");
  expect(events.some((e) => e.includes("briefing_complete"))).toBe(true);
  expect(events.some((e) => e.includes("briefing_stop"))).toBe(false);
});
