import { expect, test, type Page } from "@playwright/test";

/** Leaves `gids` in the history, each read up to its given page. */
async function readTo(page: Page, positions: Record<number, number>) {
  await page.evaluate(async (positions) => {
    const { mock, pushHistory } = await import("/src/lib/mock.ts" as string);
    for (const [gid, position] of Object.entries(positions)) {
      const gallery = await mock.getGalleryDetail(Number(gid));
      pushHistory(gallery);
      localStorage.setItem(`exviewer.reader.pos.${gid}`, String(position < 0 ? gallery.pages - 1 : position));
    }
  }, positions);
}

test("Home offers the galleries left partway, and only those", async ({ page }) => {
  await page.goto("/");
  const row = page.getByRole("region", { name: "Continue reading" });
  await expect(page.locator("main a[href^='/gallery/']").first()).toBeVisible();
  await expect(row).toHaveCount(0);

  await readTo(page, { 1000001: 12, 1000014: -1, 1000027: 0 });
  await page.reload();
  await expect(row.getByRole("link")).toHaveCount(1);
  await expect(row).toContainText("13 / 188");

  const search = page.getByRole("combobox", { name: "Search galleries" });
  await search.fill("garden");
  await expect(row).toHaveCount(0);
  await expect(page.getByText(/^\d+ results$/)).toBeVisible();
  await search.fill("");

  await row.getByRole("link").click();
  await expect(page.getByRole("slider", { name: "Page", exact: true })).toHaveValue("12");
});

test("a row that appears while you were reading does not move the list", async ({ page }) => {
  await page.goto("/");
  const scroller = page.locator("[data-grid-scroll]");
  await page.locator("[data-index]").first().waitFor();
  await scroller.evaluate((el) => { el.scrollTop = 900; });
  await expect.poll(() => page.evaluate(() =>
    Object.keys(sessionStorage).some((key) => key.startsWith("exviewer.scroll")))).toBe(true);
  const inView = page.locator("main a[href^='/gallery/']").nth(9);
  const href = await inView.getAttribute("href");
  const before = (await inView.boundingBox())!.y;

  await page.getByRole("link", { name: "News", exact: true }).click();
  await readTo(page, { 1000001: 12 });
  await page.getByRole("button", { name: "Go back" }).click();
  await expect(page.getByRole("region", { name: "Continue reading" })).toBeAttached();
  const after = (await page.locator(`main a[href="${href}"]`).boundingBox())!.y;
  expect(Math.abs(after - before)).toBeLessThanOrEqual(2);
});
