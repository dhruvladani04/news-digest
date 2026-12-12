import { expect, test, type Page } from "@playwright/test";

test.use({ launchOptions: { args: ["--disable-3d-apis"] } });

const transparent = "rgba(0, 0, 0, 0)";
const bg = (page: Page, sel: string) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).backgroundColor);

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1240, height: 900 });
  await page.goto("/new/2026-12-09/");
});

test("without WebGL the landscape is drawn flat, one bar per story", async ({ page }) => {
  const svg = page.locator("#fig svg");
  await expect(svg).toBeVisible();
  await expect(svg.locator("g[data-slot]")).toHaveCount(50);
  await expect(page.locator("#fig .nogl")).toHaveText("This browser can't draw the 3D landscape, so here it is flat.");
});

test("with nothing selected the probe shows the loudest story", async ({ page }) => {
  await expect(page.locator("#probe .pk")).toHaveText("Loudest today in Entertainment");
  await expect(page.locator("#probe .why")).toContainText("and 14 other outlets. Ranks");
});

test("clicking a bar selects its story", async ({ page }) => {
  const bar = page.locator('#fig g[data-slot="finance-0"] rect').first();
  await bar.click();
  await expect(page.locator("#probe .pk")).toHaveText("Finance");
  await expect(page.locator("#probe h2")).toHaveText("Trump aide Natalie Harp emailed Fed officials to demand rate cut");
  expect(await bg(page, '.row[data-slot-id="finance-0"]')).not.toBe(transparent);
  await expect(bar).toHaveAttribute("stroke", "#fff");
});

test("hovering a row lights its bar and the probe follows", async ({ page }) => {
  await page.locator('.row[data-slot-id="geopolitics-2"] h3').hover();
  await expect(page.locator('#fig g[data-slot="geopolitics-2"] rect').first()).toHaveAttribute("stroke", "#fff");
  await expect(page.locator("#probe .pk")).toHaveText("Geopolitics");
});

test("clicking a row selects it; links in it still just open", async ({ page }) => {
  await page.locator('.row[data-slot-id="ai_tech-4"] .by').click();
  await page.mouse.move(5, 5);
  await expect(page.locator('#fig g[data-slot="ai_tech-4"] rect').first()).toHaveAttribute("stroke", "#fff");
});

test("Show in list scrolls to the story", async ({ page }) => {
  await page.locator('#fig g[data-slot="entertainment-9"] rect').first().click();
  await page.locator("#probe").getByRole("button", { name: "Show in list" }).click();
  await expect(page.locator('.row[data-slot-id="entertainment-9"]')).toBeInViewport();
});

test("scrolling past the landscape shows the strip", async ({ page }) => {
  await expect(page.locator("#strip")).not.toHaveClass(/\bon\b/);
  await page.locator("#sec-frontier").scrollIntoViewIfNeeded();
  await expect(page.locator("#strip")).toHaveClass(/\bon\b/);
  await expect(page.locator("#strip svg g[data-slot]")).toHaveCount(50);
});
