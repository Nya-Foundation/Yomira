import { expect, test, type Page } from "@playwright/test";

const continuous = () =>
  localStorage.setItem("exviewer.settings", JSON.stringify({ readerMode: "continuous" }));

// Space and PageDown reached the page-level handler, which moves the page
// index — so in the one mode built for reading across the seam, they jumped a
// whole page instead of scrolling.
test("continuous mode scrolls with the keyboard instead of paging", async ({ page }) => {
  await page.addInitScript(continuous);
  await page.goto("/read/1/abc");
  const scroll = page.locator("[data-reader-zoom]");
  await expect(scroll).toBeVisible();
  const top = () => scroll.evaluate((el) => el.scrollTop);
  const viewport = await scroll.evaluate((el) => el.clientHeight);

  await page.keyboard.press("ArrowDown");
  await expect.poll(top).toBe(120);

  await page.keyboard.press("ArrowUp");
  await expect.poll(top).toBe(0);

  // a screenful, not a page
  await page.keyboard.press("PageDown");
  await expect.poll(top).toBeCloseTo(viewport * 0.9, 0);

  await page.keyboard.press("Space");
  await expect.poll(top).toBeCloseTo(viewport * 1.8, 0);

  await page.keyboard.press("Shift+Space");
  await expect.poll(top).toBeCloseTo(viewport * 0.9, 0);
});

test("reaching the last page offers somewhere to go", async ({ page }) => {
  await page.goto("/read/1/abc");
  const slider = page.getByRole("slider", { name: "Page", exact: true });
  await expect(slider).toHaveValue("0");
  const end = page.getByRole("group", { name: "End of gallery" });
  await expect(end).toBeHidden();

  await page.keyboard.press("End");
  const last = await slider.inputValue();
  expect(Number(last)).toBeGreaterThan(0);
  // at the last page, nothing told you so: forward was simply dead
  await expect(end).toBeHidden();

  await page.keyboard.press("j");
  await expect(end).toBeVisible();
  await expect(slider).toHaveValue(last);

  await end.getByRole("button", { name: "Read again" }).click();
  await expect(slider).toHaveValue("0");
  await expect(end).toBeHidden();
});

test("fit-width fills the width in both modes", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addInitScript(continuous);
  await page.goto("/read/1/abc");
  const strip = page.locator("[data-reader-zoom] > div");
  // the comfort cap holds the strip at 900 while fitting whole pages
  await expect.poll(() => strip.evaluate((el) => Math.round(el.getBoundingClientRect().width))).toBe(900);

  const fit = page.getByRole("button", { name: "Toggle page fit" });
  await fit.click();
  await expect(fit).toHaveAttribute("aria-pressed", "true");
  await expect
    .poll(() => strip.evaluate((el) => Math.round(el.getBoundingClientRect().width)))
    .toBeGreaterThan(1200);

  // paged mode gains a scroller so a page taller than the viewport is reachable
  await page.getByRole("button", { name: "Toggle reading mode" }).click();
  const scroller = page.locator("[data-page-scroll]");
  await expect(scroller).toBeVisible();
  const widths = await page.evaluate(() => {
    const box = document.querySelector("[data-page-scroll]")!;
    const img = box.querySelector("img");
    return { box: Math.round(box.clientWidth), img: img ? Math.round(img.getBoundingClientRect().width) : -1 };
  });
  expect(widths.img).toBe(widths.box);
});

/** Every third demo page becomes a tall strip and every third a landscape spread. */
async function mixedPageShapes(page: Page) {
  await page.route("**/src/lib/mock/artwork.ts*", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /export function demoPage\([^)]*\)\s*\{/,
      `$&
        const [w, h] = [[800, 1130], [800, 6000], [1600, 900]][index % 3];
        return "data:image/svg+xml," + encodeURIComponent(\`<svg xmlns="http://www.w3.org/2000/svg" width="\${w}" height="\${h}"/>\`);`,
    );
    await route.fulfill({ response, body });
  });
}

// Every page used to get a 1.41 box, which drew an 800x6000 strip 73px wide.
test("continuous mode gives each page its own shape and holds the page being read", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() =>
    localStorage.setItem("exviewer.settings", JSON.stringify({ readerMode: "continuous", readerFit: "width", readerPreloadCount: 0 })));
  await mixedPageShapes(page);
  const slider = page.getByRole("slider", { name: "Page", exact: true });
  const image = (n: number) => page.getByRole("img", { name: `Page ${n}`, exact: true });
  const shape = (n: number) => image(n).evaluate((el) => [el.clientWidth, el.clientHeight]);
  const top = (n: number) => image(n).evaluate((el) => Math.round(el.getBoundingClientRect().top));

  // Page 6 is a landscape spread, short enough to leave page 7 mid-screen.
  await page.goto("/read/1/abc?p=5");
  await expect.poll(() => shape(6)).toEqual([390, 219]);
  await expect.poll(() => shape(5)).toEqual([390, 2925]);
  expect(await top(6)).toBeGreaterThan(0);
  expect(await top(6)).toBeLessThan(200);
  await expect(slider).toHaveValue("5");

  // Going back into page 5 before it has loaded unfolds it upwards, so page 6 stays put.
  await page.goto("/read/1/abc?p=7");
  await expect.poll(() => shape(7)).toEqual([390, 551]);
  await page.locator("[data-reader-zoom]").evaluate((el) => { el.scrollTop -= 1050; });
  await expect(slider).toHaveValue("5");
  const before = await top(7);
  await expect.poll(() => shape(5)).toEqual([390, 2925]);
  expect(Math.abs((await top(7)) - before)).toBeLessThanOrEqual(3);
  await expect(slider).toHaveValue("5");
});

test("fit-width scrolls a tall page before the wheel turns it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addInitScript(() =>
    localStorage.setItem("exviewer.settings", JSON.stringify({ readerFit: "width" })));
  await page.goto("/read/1/abc?p=2");
  const slider = page.getByRole("slider", { name: "Page", exact: true });
  const scroller = page.locator("[data-page-scroll]");
  const top = () => scroller.evaluate((el) => el.scrollTop);
  await expect(scroller.locator("img")).toBeVisible();
  await expect.poll(() => scroller.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeGreaterThan(200);

  await page.mouse.move(640, 500);
  await page.mouse.wheel(0, 120);
  await expect.poll(top).toBeGreaterThan(100);
  await expect(slider).toHaveValue("2");

  await scroller.evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await page.waitForTimeout(250);
  // One flick at the edge turns one page, however many events it sends.
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, 120);
  await expect(slider).toHaveValue("3");
  await expect.poll(top).toBeLessThan(500);
  await expect(slider).toHaveValue("3");
});
