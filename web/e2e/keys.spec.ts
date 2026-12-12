import { expect, test, type Page } from "@playwright/test";

test.use({ reducedMotion: "reduce" });

const rowTitle = (page: Page, slot: string) => page.locator(`.row[data-slot-id="${slot}"] h3`).innerText();

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1240, height: 900 });
  await page.goto("/new/2026-12-09/");
});

async function tabIntoFigure(page: Page) {
  await page.locator(".edition a.howb").focus(); // the last control before the landscape
  await page.keyboard.press("Tab");
  await expect(page.locator("#fig")).toBeFocused();
}

test("Tab reaches the landscape and selects the loudest story", async ({ page }) => {
  await tabIntoFigure(page);
  await expect(page.locator("#probe .pk")).toHaveText("Entertainment");
  await expect(page.locator("#probe h2")).toContainText("Matt Reeves");
});

test("arrows and Home move the selection, the probe follows, the day stays", async ({ page }) => {
  await tabIntoFigure(page);
  await page.keyboard.press("Home");
  await expect(page.locator("#probe .pk")).toHaveText("AI & Tech");
  await expect(page.locator("#probe h2")).toHaveText(await rowTitle(page, "ai_tech-0"));
  await page.keyboard.press("ArrowUp");
  await expect(page.locator("#probe h2")).toHaveText(await rowTitle(page, "ai_tech-2"));
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#probe h2")).toHaveText(await rowTitle(page, "ai_tech-3"));
  await page.keyboard.press("End");
  await expect(page.locator("#probe h2")).toHaveText(await rowTitle(page, "entertainment-9"));
  await expect(page.locator("h1#day")).toHaveText("Wednesday 9 December");
});

test("Enter goes to the probe's Read link; Escape clears the selection", async ({ page }) => {
  await tabIntoFigure(page);
  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  await expect(page.locator("#probe a.read")).toBeFocused();
  await page.locator("#fig").focus();
  await page.keyboard.press("Escape");
  await expect(page.locator("#probe .pk")).toHaveText("Loudest today in Entertainment");
});

test("T toggles the theme", async ({ page }) => {
  await page.locator("h1#day").click();
  await page.keyboard.press("t");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
  await page.keyboard.press("T");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "sunrise");
});

test("J and K move focus through the story rows", async ({ page }) => {
  await page.locator("h1#day").click();
  const links = page.locator("#list .row h3 a");
  await page.keyboard.press("j");
  await expect(links.nth(0)).toBeFocused();
  await page.keyboard.press("j");
  await expect(links.nth(1)).toBeFocused();
  await page.keyboard.press("k");
  await expect(links.nth(0)).toBeFocused();
});

test("keys do nothing while a dialog is open or a text field has focus", async ({ page }) => {
  await page.locator("#shareDay").click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.keyboard.press("t");
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "sunrise");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.evaluate(() => { const i = document.createElement("input"); i.id = "probe-input"; document.body.append(i); });
  await page.locator("#probe-input").focus();
  await page.keyboard.press("t");
  await page.keyboard.press("j");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "sunrise");
  await expect(page.locator("#probe-input")).toBeFocused();
  await expect(page.locator("h1#day")).toHaveText("Wednesday 9 December");
});
