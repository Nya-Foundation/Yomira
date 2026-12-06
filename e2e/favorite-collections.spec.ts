import { expect, test } from "@playwright/test";

test("collections carry the site's names on the favorites page and the gallery page", async ({ page }) => {
  await page.goto("/favorites");
  const toRead = page.getByRole("button", { name: /^To read/ });
  await expect(toRead).toHaveText("To read");

  // The gallery page has the names without asking again.
  await page.goto("/gallery/1/abc");
  await page.getByRole("button", { name: "Favorite", exact: true }).click();
  await page.getByRole("button", { name: "To read", exact: true }).click();
  await expect(page.getByRole("button", { name: "Favorited - To read", exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Favorites", exact: true }).click();
  await expect(toRead).toHaveText("To read1");
});
