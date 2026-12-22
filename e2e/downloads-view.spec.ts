import { expect, test } from "@playwright/test";

test("downloads can be searched, filtered by status and reordered", async ({ page }) => {
  await page.goto("/");
  // Three demo galleries as downloads: the newest done, the two older ones paused.
  const titles: string[] = await page.evaluate(async () => {
    const { mock } = await import("/src/lib/mock.ts" as string);
    const { DEFAULT_LIST_PARAMS } = await import("/src/lib/types.ts" as string);
    const { galleries } = await mock.getGalleryList("home", { ...DEFAULT_LIST_PARAMS, page: 0 });
    localStorage.setItem("exviewer.downloads.seeded", "1");
    localStorage.setItem("exviewer.downloads", JSON.stringify(galleries.slice(0, 3).map((gallery: any, index: number) => ({
      gid: gallery.gid, token: gallery.token, state: index === 0 ? "done" : "paused", label: null,
      finishedPages: index === 0 ? gallery.pages : 5, error: null, time: 1788739200000 - index * 3600000,
    }))));
    return galleries.slice(0, 3).map((gallery: any) => gallery.title);
  });
  await page.goto("/downloads");
  const rows = page.locator("main a.truncate");
  await expect(rows).toHaveText(titles);

  await page.getByRole("combobox", { name: "Order" }).selectOption("oldest");
  await expect(rows).toHaveText([...titles].reverse());

  const search = page.getByRole("searchbox", { name: "Search downloads" });
  await search.fill(titles[1].toUpperCase());
  await expect(rows).toHaveText(titles.filter((title) => title.toLowerCase().includes(titles[1].toLowerCase())).reverse());

  await search.fill("no such download title");
  await expect(page.getByText("No downloads match")).toBeVisible();
  await page.getByRole("button", { name: "Show all downloads" }).click();
  // Clearing the filters keeps the chosen order.
  await expect(rows).toHaveText([...titles].reverse());

  await page.getByRole("combobox", { name: "Status" }).selectOption("done");
  await expect(rows).toHaveText([titles[0]]);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("a long queue stays light, and each row leads to its gallery, label and removal", async ({ page }) => {
    await page.addInitScript(() => {
      if (localStorage.getItem("exviewer.downloads")) return;
      localStorage.setItem("exviewer.downloads.seeded", "1");
      localStorage.setItem("exviewer.download-labels", JSON.stringify(["Keep"]));
      localStorage.setItem("exviewer.downloads", JSON.stringify(Array.from({ length: 300 }, (_, i) => ({
        gid: 1000001 + i * 13, token: "abc", label: null, time: 1788739200000 - i * 1000,
        ...(i === 0 ? { state: "paused", finishedPages: 5, error: "509" } : { state: "done", finishedPages: 400, error: null }),
      }))));
    });
    await page.goto("/downloads");
    const rows = page.locator("main [data-index]");
    await expect(rows.first()).toContainText("Your image quota is used up");
    expect(await rows.count()).toBeLessThan(40);
    expect((await rows.nth(1).boundingBox())!.height).toBeLessThan(100);

    const second = rows.nth(1);
    await second.getByRole("button", { name: /^Actions for / }).click();
    await page.getByRole("menuitem", { name: "Assign label" }).click();
    await page.getByRole("menuitemradio", { name: "Keep" }).click();
    await expect(second).toContainText("Keep");

    await second.getByRole("button", { name: /^Actions for / }).click();
    await page.getByRole("menuitem", { name: "Remove download" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByText("Download removed")).toBeVisible();

    await rows.nth(2).getByRole("button", { name: /^Actions for / }).click();
    await page.getByRole("menuitem", { name: "Open gallery page" }).click();
    await expect(page).toHaveURL(/\/gallery\/\d+\/abc$/);
  });
});
