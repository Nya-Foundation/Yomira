import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const covers = "main a[href^='/gallery/']";

test("covers start near the top of a phone and every list control is still in reach", async ({ page }) => {
  await page.goto("/");
  const first = page.locator(covers).first();
  await expect(first).toBeVisible();
  expect((await first.boundingBox())!.y).toBeLessThan(230);

  await page.getByRole("button", { name: "List options" }).click();
  for (const name of ["Search by image", "Jump to page", "Add quick search", "Detailed list"]) {
    await expect(page.getByRole("menu").getByText(name, { exact: true })).toBeVisible();
  }
});

test("the feeds are tabs on a phone and Home stays lit in the bottom bar", async ({ page }) => {
  await page.goto("/");
  const feeds = page.getByRole("navigation", { name: "Feeds" });
  for (const name of ["Popular", "Watched", "Toplist"]) {
    await feeds.getByRole("link", { name }).click();
    await expect(feeds.getByRole("link", { name })).toHaveAttribute("aria-current", "page");
    await expect(page.locator(covers).first()).toBeVisible();
  }
  const bar = page.getByRole("navigation", { name: "Primary" });
  const color = (name: string) => bar.getByRole("link", { name }).evaluate((el) => getComputedStyle(el).color);
  expect(await color("Home")).not.toBe(await color("History"));
  await bar.getByRole("link", { name: "History" }).click();
  await expect(page).toHaveURL(/\/history$/);
});
