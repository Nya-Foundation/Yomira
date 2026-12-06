import { expect, test } from "@playwright/test";

test("a saved search restores its keyword and its filters", async ({ page }) => {
  await page.goto("/");
  const categories = page.getByRole("button", { name: "Category filters" });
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
  await sheet.getByRole("button", { name: "All categories" }).click();
  await sheet.getByRole("button", { name: "Apply" }).click();
  await expect(categories).not.toContainText("1");

  await chip.click();
  await expect(input).toHaveValue("language:english");
  await expect(categories).toContainText("1");
});
