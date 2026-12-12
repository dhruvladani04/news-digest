import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("digestTrackDebug", "1"));
  await page.goto("/new/2026-12-09/");
});

test("the outlet meter opens a picker of every outlet's article", async ({ page }) => {
  const row = page.locator("article.row").filter({ has: page.locator("button.meter") }).first();
  await row.locator("button.meter").click();
  const dlg = page.locator("dialog[open]");
  await expect(dlg).toBeVisible();
  await expect(dlg.locator("h3")).toHaveText(await row.locator("a.hl").innerText());
  expect(await dlg.locator(".pl a[href^='http']").count()).toBeGreaterThan(1);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("the share sheet offers the day's picture and its own link", async ({ page }) => {
  await page.locator("#shareDay").click();
  const dlg = page.locator("dialog[open]");
  await expect(dlg.locator("#shareTitle")).toHaveText("The digest for Wednesday 9 December");
  await expect(dlg.locator(".share-link a")).toHaveText(/\/new\/2026-12-09\/\?from=share$/);
  // the picture is drawn only on Netlify; locally it is missing and the sheet says so
  await expect(dlg.locator(".share-note")).toContainText(/picture/);
  await dlg.getByRole("button", { name: "Close" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("the share picture points at the day's image when it exists", async ({ page }) => {
  await page.route("**/share/2026-12-09.png", (r) =>
    r.fulfill({ contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") }));
  await page.locator("#shareDay").click();
  await expect(page.locator("dialog[open] img.share-img")).toHaveAttribute("src", "/share/2026-12-09.png");
  await expect(page.locator("dialog[open] a[download]")).toHaveAttribute("download", "daily-digest-2026-12-09.png");
});

test("the theme switches to night and stays after a reload", async ({ page }) => {
  await page.locator("#sun").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
  await expect(page.locator("#sun")).toHaveAttribute("aria-label", "Switch to sunrise");
});

test("opening a story is counted", async ({ page, context }) => {
  const logs: string[] = [];
  page.on("console", (m) => logs.push(m.text()));
  const popup = context.waitForEvent("page");
  await page.locator("article.row a.hl").first().click();
  await (await popup).close();
  await expect.poll(() => logs.some((l) => l.includes("[track]") && l.includes("story_open"))).toBe(true);
});

test("analytics stays off without a website id", async ({ page }) => {
  await expect(page.locator("script[src*='umami']")).toHaveCount(0);
});

test("arriving from a shared link is counted and the marker removed", async ({ page }) => {
  const logs: string[] = [];
  page.on("console", (m) => logs.push(m.text()));
  await page.goto("/new/2026-12-09/?from=share");
  await expect.poll(() => logs.some((l) => l.includes("share_arrival"))).toBe(true);
  await expect(page).toHaveURL(/\/new\/2026-12-09\/$/);
});

test("picking an outlet opens it and closes the picker", async ({ page, context }) => {
  await page.locator("button.meter").first().click();
  const popup = context.waitForEvent("page");
  await page.locator("dialog[open] .pl a[href^='http']").first().click();
  await (await popup).close();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});
