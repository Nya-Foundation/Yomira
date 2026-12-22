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
  await page.goto("/read/1000001/486ef");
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

  await end.getByRole("button", { name: "Rate this gallery" }).click();
  const rating = page.getByRole("dialog", { name: "Rate this gallery" });
  await rating.getByRole("slider").press("End");
  await rating.getByRole("button", { name: "Submit rating" }).click();
  await expect(end.getByRole("button", { name: "Your rating: 5 / 5" })).toBeVisible();

  await end.getByRole("button", { name: "Favorite" }).click();
  await page.getByRole("menuitemradio").nth(2).click();
  await expect(end.getByRole("button", { name: /^Favorited - / })).toBeVisible();

  const more = end.getByRole("link", { name: /^More by / });
  await expect(more).toHaveAttribute("href", /^\/\?search=(artist|group)%3A/);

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

/** Every third demo page becomes a tall strip and every third a landscape spread, from `first` on. */
async function mixedPageShapes(page: Page, first = 0) {
  await page.route("**/src/lib/mock/artwork.ts*", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /export function demoPage\([^)]*\)\s*\{/,
      `$&
        const [w, h] = [[800, 1130], [800, 6000], [1600, 900]][(index + ${first}) % 3];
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

test("a zoomed page stops at its edges, and a double tap zooms in and out", async ({ page }) => {
  await page.goto("/read/1/abc");
  const image = page.getByRole("img", { name: "Page 1", exact: true });
  const slider = page.getByRole("slider", { name: "Page", exact: true });
  await expect(image).toBeVisible();
  const surface = (await page.locator("[data-reader-surface]").boundingBox())!;
  const middle = [surface.x + surface.width / 2, surface.y + surface.height / 2] as const;
  const zoom = () => image.evaluate((el) => Number(el.style.transform.match(/scale\((.+)\)/)![1]));

  await page.mouse.dblclick(...middle);
  await expect.poll(zoom).toBe(2.5);
  // The first of the two taps must not also toggle the controls.
  await page.waitForTimeout(400);
  await expect(slider).toBeVisible();

  for (let i = 0; i < 6; i++) {
    await page.mouse.move(middle[0], surface.y + 200);
    await page.mouse.down();
    await page.mouse.move(middle[0] + 300, surface.y + 800, { steps: 4 });
    await page.mouse.up();
  }
  await page.waitForTimeout(200);
  const box = (await image.boundingBox())!;
  const bar = (await slider.locator("..").boundingBox())!;
  expect(box.y).toBeLessThanOrEqual(bar.y + bar.height + 2);
  expect(box.y + box.height).toBeGreaterThanOrEqual(surface.y + surface.height);

  await page.mouse.dblclick(...middle);
  await expect.poll(zoom).toBe(1);
});

test("a double tap in fit-width zooms around the point tapped", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("exviewer.settings", JSON.stringify({ readerFit: "width" })));
  await page.goto("/read/1/abc");
  const image = page.getByRole("img", { name: "Page 1", exact: true });
  await expect(image).toBeVisible();
  const before = (await image.boundingBox())!;
  // Shorter than the screen, where the scroller is taller than the page in it.
  expect(before.height).toBeLessThan(700);
  const at = { x: before.x + before.width / 2, y: before.y + before.height / 2 };
  await page.mouse.dblclick(at.x, at.y);
  await expect.poll(async () => (await image.boundingBox())!.width).toBeCloseTo(before.width * 2.5, 0);
  const after = (await image.boundingBox())!;
  expect(Math.abs(after.y + after.height / 2 - at.y)).toBeLessThan(3);
  expect(Math.abs(after.x + after.width / 2 - at.x)).toBeLessThan(3);
});

test("the end of a tall last page is not announced before it has loaded", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() =>
    localStorage.setItem("exviewer.settings", JSON.stringify({ readerMode: "continuous", readerFit: "width", readerPreloadCount: 0 })));
  await mixedPageShapes(page, 2);
  await page.goto("/read/1/abc");
  const slider = page.getByRole("slider", { name: "Page", exact: true });
  await expect(slider).toHaveValue("0");
  const count = Number(await slider.getAttribute("max")) + 1;

  await page.locator("[data-reader-zoom]").evaluate((el) => { el.scrollTop = el.scrollHeight; });
  const last = page.getByRole("img", { name: `Page ${count}`, exact: true });
  await expect.poll(() => last.evaluate((el) => el.clientHeight)).toBe(2925);
  const end = page.getByRole("group", { name: "End of gallery" });
  await expect(end).toBeHidden();
  await page.locator("[data-reader-zoom]").evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await expect(end).toBeVisible();
});

test("continuous mode hides the controls on a tap and scrolls sideways when zoomed", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(continuous);
  await page.goto("/read/1/abc?p=2");
  const slider = page.getByRole("slider", { name: "Page", exact: true });
  const strip = page.locator("[data-reader-zoom]");
  await expect(slider).toHaveValue("2");
  await strip.click({ position: { x: 195, y: 500 } });
  await expect(slider).toBeHidden();
  await strip.click({ position: { x: 195, y: 500 } });
  await expect(slider).toBeVisible();
  await expect(slider).toHaveValue("2");

  await expect(strip).toHaveCSS("touch-action", "pan-y");
  for (let i = 0; i < 10; i++) await page.keyboard.press("Control+=");
  await expect(strip).toHaveAttribute("data-reader-zoom", "2");
  await expect(strip).toHaveCSS("touch-action", "pan-x pan-y");
  // Zooming keeps the middle of the page in the middle of the screen.
  const { left, room } = await strip.evaluate((el) => ({ left: el.scrollLeft, room: el.scrollWidth - el.clientWidth }));
  expect(room).toBeGreaterThan(200);
  expect(Math.abs(left - room / 2)).toBeLessThanOrEqual(2);
});

test("right-to-left reading flips the toolbar with the page edges", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("exviewer.settings", JSON.stringify({ readerDirection: "rtl" })));
  await page.goto("/read/1/abc?p=4");
  const slider = page.getByRole("slider", { name: "Page", exact: true });
  await expect(slider).toHaveValue("4");
  const bar = slider.locator("..");
  const next = bar.getByRole("button", { name: "Next page" });
  expect((await next.boundingBox())!.x).toBeLessThan((await slider.boundingBox())!.x);
  await next.click();
  await expect(slider).toHaveValue("5");
  // The start of the gallery is on the right.
  const track = (await slider.boundingBox())!;
  await page.mouse.click(track.x + track.width - 4, track.y + track.height / 2);
  await expect(slider).toHaveValue("0");
});
