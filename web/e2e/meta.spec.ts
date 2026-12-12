import { expect, test, type Page } from "@playwright/test";

const meta = (page: Page, sel: string) => page.locator(`head meta[${sel}]`).getAttribute("content");

test("a day's page carries its own link preview", async ({ page }) => {
  await page.goto("/new/2026-12-09/");
  await expect(page).toHaveTitle("Daily Digest for Wednesday 9 December 2026");
  expect(await meta(page, 'property="og:title"')).toBe("Daily Digest for Wednesday 9 December 2026");
  expect(await meta(page, 'property="og:image"')).toMatch(/^https?:\/\/[^/]+\/share\/2026-12-09\.png$/);
  expect(await meta(page, 'property="og:image:width"')).toBe("1200");
  expect(await meta(page, 'name="twitter:card"')).toBe("summary_large_image");
  expect(await meta(page, 'name="description"')).toMatch(/^The loudest story reached 15 outlets, in Entertainment\./);
  expect(await meta(page, 'property="og:url"')).toMatch(/\/new\/2026-12-09\/$/);
});

test("the front page previews the newest day", async ({ page }) => {
  const latest = (await (await page.request.get("/data/index.json")).json()).latest as string;
  await page.goto("/new/");
  expect(await meta(page, 'property="og:image"')).toMatch(new RegExp(`/share/${latest}\\.png$`));
  await expect(page).toHaveTitle(/^Daily Digest for /);
});
