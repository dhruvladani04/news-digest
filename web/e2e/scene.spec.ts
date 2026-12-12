import { expect, test, type Page } from "@playwright/test";

// SwiftShader gives headless Chrome a software WebGL; reduced motion shows final states at once.
test.use({
  launchOptions: { args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] },
  reducedMotion: "reduce",
});

// software WebGL renders a few frames a second; these tests wait on it
test.describe.configure({ timeout: 90_000 });

// window.__landscape (the SceneApi) is declared in components/Figure.tsx; exposed when NEXT_PUBLIC_E2E=1

const errors: string[] = [];

async function ready(page: Page) {
  await page.waitForFunction(() => !!window.__landscape && window.__landscape.labels().length > 0);
}

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1240, height: 900 });
  await page.goto("/new/2026-12-09/");
});

test("the landscape is drawn in 3D on a canvas, not flat", async ({ page }) => {
  await expect(page.locator("#fig canvas")).toBeVisible();
  await expect(page.locator("#fig svg")).toHaveCount(0);
  await expect(page.locator("#fig .nogl")).toHaveCount(0);
  await ready(page);
  await expect(page.locator("#fig .tag").filter({ hasText: "Entertainment" })).toBeVisible();
});

test("clicking the loudest column selects it", async ({ page }) => {
  await ready(page);
  const loud = "entertainment-0";
  const p = await page.evaluate((id) => window.__landscape!.labels().find((l) => l.slotId === id)!, loud);
  const box = (await page.locator("#fig canvas").boundingBox())!;
  await page.mouse.click(box.x + p.x, box.y + p.y);
  // moving away ends the hover: only a real click keeps it selected
  await page.mouse.move(5, 5);
  await expect.poll(() => page.evaluate(() => window.__landscape!.selected())).toBe(loud);
  await expect(page.locator("#probe .pk")).toHaveText("Entertainment");
});

test("hovering a row selects its slot in the scene and the probe follows", async ({ page }) => {
  await ready(page);
  await page.locator('.row[data-slot-id="geopolitics-2"] h3').hover();
  await expect.poll(() => page.evaluate(() => window.__landscape!.selected())).toBe("geopolitics-2");
  await expect(page.locator("#probe .pk")).toHaveText("Geopolitics");
});

test("switching to night repaints the scene at night without errors; screenshots of both moods", async ({ page }) => {
  await ready(page);
  await page.locator("#fig").screenshot({ path: "test-results/scene-sunrise.png" });
  await page.locator("#sun").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
  await page.waitForTimeout(300);
  await page.locator("#fig").screenshot({ path: "test-results/scene-night.png" });
  expect(errors).toEqual([]);
});

test("changing day morphs the scene to the new day without errors", async ({ page }) => {
  await ready(page);
  await page.locator('.row[data-slot-id="finance-0"]').click();
  await expect.poll(() => page.evaluate(() => window.__landscape!.selected())).toBe("finance-0");
  await page.locator("#prev").click();
  await expect(page.locator("h1#day")).toHaveText("Tuesday 8 December");
  await expect.poll(() => page.evaluate(() => window.__landscape!.selected())).toBeNull();
  await expect(page.locator("#fig .tag.peak").filter({ hasText: "28" })).toBeVisible();
  await page.locator("#next").click();
  await expect(page.locator("h1#day")).toHaveText("Wednesday 9 December");
  await expect(page.locator("#fig .tag.peak").filter({ hasText: "15" })).toBeVisible();
  expect(errors).toEqual([]);
});
