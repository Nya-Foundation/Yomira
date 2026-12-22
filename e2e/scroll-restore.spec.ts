import { expect, test, type Page } from "@playwright/test";
import { installFixture } from "../scripts/profiling/fixture.mjs";

// The grid persists its offset per history entry. The save used to re-read
// scrollTop when it wrote, which happens after teardown has clamped the
// container to 0 — so the restore faithfully applied a near-zero offset
// however far the user had scrolled. Browsing a feed and opening a gallery is
// the most repeated journey in the app, so this guards it directly.
test("returning from a gallery restores your place in the feed", async ({ page }) => {
  await page.goto("/");
  const scroller = page.locator("[data-grid-scroll]");
  await expect(scroller).toBeVisible();
  // Rows are virtualized off a measured width, so wait for a real row rather
  // than the first anchor appearing.
  await page.locator("[data-index]").first().waitFor();

  const target = await scroller.evaluate((el) => {
    el.scrollTop = Math.min(600, el.scrollHeight - el.clientHeight);
    return el.scrollTop;
  });
  expect(target).toBeGreaterThan(100);
  // The grid records the offset itself; wait for that rather than racing it.
  await expect
    .poll(() => page.evaluate(() => {
      const hit = Object.entries(sessionStorage).find(([k]) => k.startsWith("exviewer.scroll"));
      return hit ? Number(hit[1]) : -1;
    }))
    .toBeGreaterThan(target - 60);

  // Click a card that is already on screen. Clicking the first card would make
  // Playwright scroll back to the top to reach it, which really does move the
  // user and would make this test assert its own artefact.
  const inView = page.locator('a[href^="/gallery/"]').last();
  await inView.scrollIntoViewIfNeeded();
  const before = await scroller.evaluate((el) => el.scrollTop);
  await inView.click();
  await expect(page).toHaveURL(/\/gallery\//);

  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await page.locator('a[href^="/gallery/"]').first().waitFor();

  // Restoration lands once rows and width are measured, so poll rather than
  // assume it happened by the time the first card renders.
  await expect
    .poll(() => scroller.evaluate((el) => el.scrollTop), { timeout: 5000 })
    .toBeGreaterThan(before - 60);
});

/** Counts native list requests, and serves a long list 25 galleries at a time. */
async function countListRequests(page: Page) {
  await page.addInitScript(installFixture);
  await page.addInitScript(() => {
    const w = window as any;
    const invoke = w.__TAURI_INTERNALS__.invoke;
    w.__listRequests = [];
    w.__TAURI_INTERNALS__.invoke = async (command: string, args: any) => {
      if (command !== "get_gallery_list") return invoke(command, args);
      const { page, search } = args.params;
      w.__listRequests.push(page);
      if (w.__listFails) throw { kind: "network", message: "connection timed out" };
      const { galleries } = await invoke(command, args);
      return {
        galleries: Array.from({ length: 25 }, (_, i) => ({
          ...galleries[i % galleries.length],
          gid: page * 25 + i + 1,
          title: `${search || "Gallery"} ${page * 25 + i + 1}`,
        })),
        nextPage: page + 1,
        pages: 40,
        total: 1000,
      };
    };
  });
}

const listRequests = (page: Page) => page.evaluate(() => (window as any).__listRequests as number[]);

async function scrollThroughPages(page: Page, pages: number) {
  const scroller = page.locator("[data-grid-scroll]");
  await expect.poll(async () => {
    await scroller.evaluate((el) => { el.scrollTop = el.scrollHeight; });
    return (await listRequests(page)).length;
  }).toBeGreaterThanOrEqual(pages);
  await page.waitForTimeout(200);
  return scroller.evaluate((el) => el.scrollTop);
}

test("a long read costs neither your place nor another round of list requests", async ({ page }) => {
  await page.clock.install();
  await countListRequests(page);
  await page.goto("/");
  const top = await scrollThroughPages(page, 5);
  const before = await listRequests(page);

  await page.locator('a[href^="/gallery/"]').last().click();
  // The cache only starts to expire once the list has left the page.
  await expect(page.locator("[data-grid-scroll]")).toHaveCount(0);
  await page.clock.fastForward("02:00:00");
  await page.goBack();
  await expect.poll(() => page.locator("[data-grid-scroll]").evaluate((el) => el.scrollTop)).toBeGreaterThan(top - 60);
  await page.waitForTimeout(300);
  const repeated = (await listRequests(page)).slice(before.length).filter((n) => before.includes(n));
  expect(repeated).toEqual([]);
});

test("refresh reloads the list from its first page, and says so when it fails", async ({ page }) => {
  await countListRequests(page);
  await page.goto("/");
  await scrollThroughPages(page, 3);
  const refresh = page.getByRole("button", { name: "Refresh", exact: true });
  const seen = (await listRequests(page)).length;

  await refresh.click();
  await expect(page.getByRole("link", { name: /Gallery 1\b/ }).first()).toBeInViewport();
  expect(await page.locator("[data-grid-scroll]").evaluate((el) => el.scrollTop)).toBe(0);
  expect((await listRequests(page))[seen]).toBe(0);

  await page.evaluate(() => { (window as any).__listFails = true; });
  await refresh.click();
  await expect(page.getByRole("button", { name: "Retry", exact: true })).toBeVisible();
  await page.evaluate(() => { (window as any).__listFails = false; });
  await refresh.click();
  await expect(page.getByRole("link", { name: /Gallery 1\b/ }).first()).toBeVisible();

  await page.goto("/settings");
  await expect(refresh).toHaveCount(0);
});

test("clearing a search returns to your place in the feed", async ({ page }) => {
  await countListRequests(page);
  await page.goto("/");
  const top = await scrollThroughPages(page, 4);
  const search = page.getByRole("combobox", { name: "Search galleries", exact: true });
  await search.fill("example");
  await search.press("Enter");
  await expect(page.getByRole("link", { name: /example 1\b/ }).first()).toBeInViewport();
  await page.getByRole("button", { name: "Clear search" }).click();
  await search.press("Enter");
  await expect.poll(() => page.locator("[data-grid-scroll]").evaluate((el) => el.scrollTop)).toBeGreaterThan(top - 60);
});
