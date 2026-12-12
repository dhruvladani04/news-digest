import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1240, height: 900 });
  await page.goto("/new/2026-12-09/");
});

test("the How it works link goes to the section", async ({ page }) => {
  await page.locator(".edition a", { hasText: "How it works" }).click();
  await expect(page).toHaveURL(/#how$/);
  await expect(page.locator("#how h2")).toBeInViewport();
});

test("it shows the day's funnel with real numbers", async ({ page }) => {
  await expect(page.locator("#how h2")).toHaveText("1,077 headlines in, 50 columns out");
  await expect(page.locator("#how .fr b")).toHaveText(["1,077", "1,066", "855", "175", "50"]);
  await expect(page.locator("#how .lede")).toContainText("Wednesday 9 December");
});

test("it describes today's pipeline, not each archive day's", async ({ page }) => {
  await page.goto("/new/2026-08-06/");
  await expect(page.locator("#how .lede")).toContainText("How the digest is made today");
  await expect(page.locator("#how .fr")).toHaveCount(4);
  await expect(page.locator("#how")).not.toContainText("dropping shop and deal pages");
});

test("it states how success is measured", async ({ page }) => {
  await expect(page.locator("#how")).toContainText("North star: readers who come back on 4 or more days a week.");
  await expect(page.locator("#how")).not.toContainText(/\barcs?\b/i);
});

test("the numbers follow an in-place day change", async ({ page }) => {
  await page.locator("#prev").click();
  await expect(page.locator("h1#day")).toHaveText("Tuesday 8 December");
  await expect(page.locator("#how .lede")).toContainText("Tuesday 8 December");
  await expect(page.locator("#how h2")).not.toHaveText("1,077 headlines in, 50 columns out");
});
