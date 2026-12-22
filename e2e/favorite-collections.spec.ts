import { expect, test } from "@playwright/test";

test("collections carry the site's names on the favorites page and the gallery page", async ({ page }) => {
  await page.goto("/favorites");
  const toRead = page.getByRole("button", { name: /^To read/ });
  await expect(toRead).toHaveText("To read");

  // The gallery page has the names without asking again.
  await page.goto("/gallery/1/abc");
  await page.getByRole("button", { name: "Favorite", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "To read", exact: true }).click();
  await expect(page.getByRole("button", { name: "Favorited - To read", exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Favorites", exact: true }).click();
  await expect(toRead).toHaveText("To read1");
});

test("a favorite keeps its note when it moves to another collection, and is only removed on purpose", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.getItem("exviewer.favorites") ??
      localStorage.setItem("exviewer.favorites", JSON.stringify([{ gid: 1000001, slot: 0, note: "keep me", time: 1 }])),
  );
  await page.goto("/gallery/1000001/486ef");
  await page.getByRole("button", { name: "Favorited - Favorites 0" }).click();
  await expect(page.getByRole("menuitemradio", { name: "Favorites 0" })).toBeChecked();
  await page.getByRole("menuitemradio", { name: "Favorites 1" }).click();
  await expect(page.getByText("Added to favorites", { exact: true })).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: "Favorited - Favorites 1" }).click();
  await page.getByRole("menuitem", { name: "Favorite note" }).click();
  await expect(page.getByRole("dialog").getByRole("textbox")).toHaveValue("keep me");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Favorited - Favorites 1" }).click();
  await page.getByRole("menuitem", { name: "Remove from favorites" }).click();
  await expect(page.getByRole("button", { name: "Favorite", exact: true })).toBeVisible();
});
