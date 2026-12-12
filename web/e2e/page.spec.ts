import { expect, test } from "@playwright/test";

test.describe("9 December", () => {
  test.beforeEach(async ({ page }) => { await page.goto("/new/2026-12-09/"); });

  test("shows the date and the finding", async ({ page }) => {
    await expect(page.locator("h1")).toHaveText("Wednesday 9 December");
    await expect(page.locator(".finding")).toHaveText(/^The loudest story reached 15 outlets, in Entertainment\./);
    await expect(page.locator(".finding b")).toHaveText("15 outlets");
  });

  test("lists five sectors in order with ten stories each", async ({ page }) => {
    await expect(page.locator("section.sec h2")).toHaveText(["AI & Tech", "Finance & Markets", "Geopolitics & Defense", "Startups, Science & Energy", "Entertainment"]);
    await expect(page.locator("section.sec > article.row[data-story-id]")).toHaveCount(50);
  });

  test("opens headlines at the source in a new tab", async ({ page }) => {
    const first = page.locator("#sec-ai_tech article.row a.hl").first();
    await expect(first).toHaveAttribute("target", "_blank");
    await expect(first).toHaveAttribute("href", /^https:\/\//);
  });

  test("links the rail to each sector", async ({ page }) => {
    const rail = page.locator("nav.rail a[data-sec]");
    await expect(rail).toHaveCount(5);
    await expect(rail.first()).toHaveAttribute("href", "#sec-ai_tech");
  });

  test("says how the day was built", async ({ page }) => {
    await expect(page.locator("#health")).toContainText("65 of 71 feeds");
    await expect(page.locator("#health")).toContainText("No answer from Business Standard");
  });

  test("links neighbouring days", async ({ page }) => {
    await expect(page.locator("#prev")).toHaveAttribute("href", "/new/2026-12-08/");
    await expect(page.locator("#next")).toHaveAttribute("href", "/new/2026-12-10/");
  });

  test("marks an opened story as read", async ({ page, context }) => {
    const row = page.locator("#sec-finance article.row").first();
    const popup = context.waitForEvent("page");
    await row.locator("a.hl").click();
    await (await popup).close();
    await expect(row).toHaveClass(/\bread\b/);
    await page.reload();
    await expect(page.locator("#sec-finance article.row").first()).toHaveClass(/\bread\b/);
  });
});

test("an old digest opens each story directly, without an outlet picker", async ({ page }) => {
  await page.goto("/new/2026-08-06/");
  await expect(page.locator("section.sec > article.row")).not.toHaveCount(0);
  await expect(page.locator("button.meter")).toHaveCount(0);
});

test("headline text shows special characters literally", async ({ page }) => {
  await page.goto("/new/2026-12-11/");
  await expect(page.getByText("BBC Sets Season 5 Premiere Date & Drops Teaser Trailer")).toBeVisible();
});

test("the oldest day has no earlier-day link", async ({ page }) => {
  await page.goto("/new/2026-08-06/");
  await expect(page.locator("#prev")).toBeDisabled();
});
