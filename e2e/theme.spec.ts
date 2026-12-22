import { expect, test } from "@playwright/test";

test("the system theme follows the system until a theme is picked", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/settings");
  const root = page.locator("html");
  await expect(root).not.toHaveClass(/light/);

  await page.getByRole("combobox", { name: "Theme", exact: true }).selectOption("system");
  await expect(root).toHaveClass(/light/);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(root).not.toHaveClass(/light/);
  await page.emulateMedia({ colorScheme: "light" });
  await page.reload();
  await expect(root).toHaveClass(/light/);

  await page.getByRole("button", { name: "Toggle theme" }).click();
  await expect(root).not.toHaveClass(/light/);
  await expect(page.getByRole("combobox", { name: "Theme", exact: true })).toHaveValue("dark");
});
