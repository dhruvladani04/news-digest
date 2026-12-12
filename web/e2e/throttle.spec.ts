import { expect, test } from "@playwright/test";

// the flat landscape redraws quickly, so the first change lands well inside the 700 ms window
test.use({ launchOptions: { args: ["--disable-3d-apis"] } });

test("a second arrow press right after a day change is ignored", async ({ page }) => {
  await page.goto("/new/2026-12-10/");
  // both presses come from one script, the second as soon as the first day has drawn
  const gap = await page.evaluate(async () => {
    const key = () => { const e = new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }); document.body.dispatchEvent(e); return e.timeStamp; };
    const t0 = key();
    const h1 = document.querySelector("h1#day")!;
    await new Promise<void>((ok) => { const mo = new MutationObserver(() => { if (h1.textContent === "Wednesday 9 December") { mo.disconnect(); ok(); } }); mo.observe(h1, { childList: true, characterData: true, subtree: true }); });
    await new Promise((ok) => setTimeout(ok, 100)); // let the page settle on the new day
    return key() - t0;
  });
  test.skip(gap >= 700, `the first change took ${gap} ms, past the throttle window`);
  await page.waitForTimeout(800);
  await expect(page.locator("h1#day")).toHaveText("Wednesday 9 December");
});
