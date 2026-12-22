import { expect, test } from "@playwright/test";

test("a saved search restores its keyword and its filters", async ({ page }) => {
  await page.goto("/");
  const categories = page.getByRole("button", { name: /^Filters/ });
  const input = page.getByRole("combobox", { name: "Search galleries", exact: true });
  const sheet = page.locator("dialog[open]");

  await categories.click();
  await sheet.getByRole("button", { name: "Manga", exact: true }).click();
  await sheet.getByRole("button", { name: "Apply" }).click();
  await input.fill("language:english");

  await page.getByRole("button", { name: "Add quick search", exact: true }).click();
  const save = page.getByRole("button", { name: "Save this search", exact: true });
  await save.click();
  const chip = page.getByRole("button", { name: "Apply quick search language:english", exact: true });
  await expect(chip).toHaveAttribute("title", "Manga");
  // The search on screen is the saved one, so there is nothing left to save.
  await expect(save).toHaveCount(0);

  await input.fill("");
  await categories.click();
  await sheet.getByRole("button", { name: "Reset" }).click();
  await sheet.getByRole("button", { name: "Apply" }).click();
  await expect(categories).not.toContainText("1");

  await chip.click();
  await expect(input).toHaveValue("language:english");
  await expect(categories).toContainText("1");
});

test("a saved search deleted by mistake comes back whole", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.getItem("exviewer.quicksearch") ??
      localStorage.setItem("exviewer.quicksearch", JSON.stringify([
        { id: 1, name: "Good manga", keyword: "garden", categories: "Manga", minRating: 4, minPages: -1, maxPages: -1, time: 1 },
      ])),
  );
  await page.goto("/");
  const chip = page.getByRole("button", { name: "Apply quick search Good manga" });
  await page.getByRole("button", { name: "Delete quick search Good manga" }).click();
  await expect(chip).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await chip.click();
  await expect(page.getByRole("combobox", { name: "Search galleries", exact: true })).toHaveValue("garden");
  await expect(page.getByRole("button", { name: "Filters (2)" })).toBeVisible();
});
