import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test("the gallery page does not scroll sideways and its favorite menu stays on screen", async ({ page }) => {
  await page.goto("/gallery/1/abc");
  await page.getByRole("button", { name: "Favorite", exact: true }).click();
  const options = page.getByRole("menuitemradio", { name: /^Favorites \d$/ });
  await expect(options).toHaveCount(10);
  for (const box of await options.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))) {
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(390);
  }
  const overflow = await page.evaluate(() =>
    [...document.querySelectorAll("main *")]
      .filter((el) => getComputedStyle(el).overflowY === "auto")
      .map((el) => el.scrollWidth - el.clientWidth),
  );
  expect(Math.max(...overflow)).toBe(0);
});

test("a delete button that waits for hover on desktop is visible on a touch screen", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("exviewer.quicksearch", JSON.stringify([
      { id: 1, name: "language:english", keyword: "language:english", categories: null, minRating: -1, minPages: -1, maxPages: -1, time: 1 },
    ])),
  );
  await page.goto("/");
  const remove = page.getByRole("button", { name: "Delete quick search language:english" });
  await expect(remove).toHaveCSS("opacity", "1");
});

test("the More sheet names its account and theme rows", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "More", exact: true }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("link", { name: /^Sign(ed)? in$/ })).toBeVisible();
  await sheet.getByRole("button", { name: "Switch to light theme" }).click();
  await expect(sheet.getByRole("button", { name: "Switch to dark theme" })).toBeVisible();
});
