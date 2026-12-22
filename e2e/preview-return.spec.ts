import { expect, test } from "@playwright/test";

test.use({ locale: "en-US" });

async function openPreview(page: import("@playwright/test").Page) {
  await page.goto("/gallery/1/255z");
  const previews = page.getByRole("region", { name: "Previews" });
  await previews.getByRole("button", { name: "Preview group 2" }).click();
  await expect(previews.getByRole("link", { name: "Page 25", exact: true })).toBeVisible();
  return previews;
}

test("retrying a failed preview reloads the image without opening the reader", async ({ page }) => {
  const previews = await openPreview(page);
  const tile = previews.getByRole("link", { name: "Page 25", exact: true });
  const image = tile.locator("img");
  // Break only this element so a retry can load the original demo thumbnail.
  await image.evaluate((img: HTMLImageElement) => { img.src = "data:image/png,broken"; });
  await previews.getByRole("button", { name: "Retry loading Page 25" }).click();

  await expect(page).toHaveURL(/\/gallery\/1\/255z$/);
  await expect(image).toBeVisible();
  await image.evaluate((img: HTMLImageElement) => img.decode());
  await tile.click();
  await expect(page).toHaveURL(/\/read\/1\/255z\?p=24$/);
});

test("returning from the reader keeps the selected preview group", async ({ page }) => {
  const previews = await openPreview(page);
  await previews.getByRole("link", { name: "Page 25", exact: true }).click();
  await expect(page).toHaveURL(/\/read\/1\/255z\?p=24$/);
  await expect(page.getByRole("slider", { name: "Page", exact: true })).toHaveValue("24");
  await page.getByRole("button", { name: "Next page", exact: true }).first().click();
  await page.getByRole("button", { name: "Go back", exact: true }).click();

  await expect(page).toHaveURL(/\/gallery\/1\/255z$/);
  await expect(previews.getByRole("button", { name: "Preview group 2" })).toHaveAttribute("aria-current", "true");
  await expect(previews.getByRole("link", { name: "Page 25", exact: true })).toBeVisible();
  await expect(previews.getByRole("link", { name: "Page 1", exact: true })).toHaveCount(0);
});

test("returning from the reader restores the detail page scroll position", async ({ page }) => {
  const previews = await openPreview(page);
  const tile = previews.getByRole("link", { name: "Page 25", exact: true });
  await tile.scrollIntoViewIfNeeded();
  const scroll = page.locator("main > .overflow-y-auto");
  const before = await scroll.evaluate((el) => el.scrollTop);
  expect(before).toBeGreaterThan(100);
  await tile.click();
  await expect(page).toHaveURL(/\/read\//);
  await page.goBack();
  await expect(page).toHaveURL(/\/gallery\//);
  await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBeGreaterThan(before - 60);
});

test("each gallery keeps its own preview group", async ({ page }) => {
  const first = await openPreview(page);
  await page.goto("/gallery/2/fixture");
  const second = page.getByRole("region", { name: "Previews" });
  await expect(second.getByRole("button", { name: "Preview group 1" })).toHaveAttribute("aria-current", "true");
  await page.goBack();
  await expect(page).toHaveURL(/\/gallery\/1\/255z$/);
  await expect(first.getByRole("button", { name: "Preview group 2" })).toHaveAttribute("aria-current", "true");
});
