import { expect, test } from "@playwright/test";

test("history shows where reading stopped and continues from there", async ({ page }) => {
  await page.goto("/");
  const gallery = await page.evaluate(async () => {
    const { mock } = await import("/src/lib/mock.ts" as string);
    const { DEFAULT_LIST_PARAMS } = await import("/src/lib/types.ts" as string);
    const [first, second] = (await mock.getGalleryList("home", { ...DEFAULT_LIST_PARAMS, page: 0 })).galleries;
    const entry = (g: any, time: number) => ({ gid: g.gid, token: g.token, title: g.title, thumb: g.thumb, category: g.category, time, pages: g.pages });
    localStorage.setItem("exviewer.history", JSON.stringify([entry(first, 2), entry(second, 1)]));
    localStorage.setItem(`exviewer.reader.pos.${first.gid}`, "12");
    return { title: first.title, pages: first.pages };
  });
  await page.goto("/history");
  await expect(page.getByText(`13 / ${gallery.pages}`)).toBeVisible();
  // Only the gallery with a saved position offers to continue.
  const resume = page.getByRole("link", { name: /^Continue at page 13/ });
  await expect(page.getByRole("link", { name: /^Continue at page/ })).toHaveCount(1);
  await resume.click();
  await expect(page.getByRole("slider", { name: "Page", exact: true })).toHaveValue("12");
});
