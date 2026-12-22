import { expect, test, type Page } from "@playwright/test";
import { installFixture } from "../scripts/profiling/fixture.mjs";

const PATH = "/gallery/1000001/486ef";
const card = (page: Page) => page.locator("main a[href^='/gallery/']").first();

test("the download button follows the download and leads to it", async ({ page }) => {
  await page.goto(PATH);
  await page.getByRole("button", { name: "Add to downloads" }).click();
  await page.getByRole("button", { name: "Open downloads: Queued" }).click();
  await expect(page).toHaveURL(/\/downloads$/);
});

test("a gallery the site refuses says why, and one that needs the network offers the downloads", async ({ page }) => {
  await page.addInitScript(installFixture);
  await page.addInitScript(() => {
    const internals = (window as any).__TAURI_INTERNALS__, original = internals.invoke;
    internals.invoke = async (command: string, args: any) => {
      if (command !== "get_gallery_detail") return original(command, args);
      throw args.gid === 1
        ? { kind: "eh", message: "This gallery is unavailable due to a copyright claim." }
        : { kind: "network", message: "dns error" };
    };
  });
  await page.goto("/gallery/1/fixture");
  await expect(page.getByRole("alert")).toContainText("unavailable due to a copyright claim", { timeout: 15_000 });
  await page.goto("/gallery/2/fixture");
  await expect(page.getByRole("alert").getByRole("link", { name: "Downloads" })).toBeVisible({ timeout: 15_000 });
});

test("a gallery points to its newer and previous versions", async ({ page }) => {
  await page.addInitScript(installFixture);
  await page.addInitScript(() => {
    const internals = (window as any).__TAURI_INTERNALS__, original = internals.invoke;
    internals.invoke = async (command: string, args: any) =>
      command !== "get_gallery_detail" ? original(command, args) : {
        gid: args.gid, token: args.token, title: `Version ${args.gid}`, titleJpn: null, category: "Manga", uploader: "fixture",
        posted: 1700000000, pages: 2, rating: 4, ratedCount: 1, favorited: 0, language: "English", thumb: "", size: 0,
        torrentCount: 0, fileCount: 2, favoriteSlot: -1, tags: [], comments: [], commentCount: 0, hasMoreComments: false,
        previewSet: { gid: args.gid, previews: [], pages: 1 }, myRating: 0,
        parent: args.gid === 9 ? { gid: 8, token: "old" } : null, newer: args.gid === 8 ? { gid: 9, token: "new" } : null,
      };
  });
  await page.goto("/gallery/8/old");
  await page.getByRole("link", { name: "A newer version of this gallery is available" }).click();
  await expect(page).toHaveURL(/\/gallery\/9\/new$/);
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Previous version" }).click();
  await expect(page).toHaveURL(/\/gallery\/8\/old$/);
});

test("a card's menu favorites and downloads it, and the card shows both", async ({ page }) => {
  await page.goto("/");
  await card(page).click({ button: "right" });
  const menu = page.getByRole("menu");
  await menu.getByRole("menuitem", { name: "Add to favorites" }).click();
  await menu.getByRole("menuitemradio").nth(3).click();
  await expect(card(page).getByRole("img", { name: /^Favorited - / })).toBeVisible();

  await card(page).click({ button: "right" });
  await menu.getByRole("menuitem", { name: "Add to downloads" }).click();
  await expect(card(page).getByRole("img", { name: "Downloads" })).toBeVisible();
  await card(page).click({ button: "right" });
  await expect(menu.getByRole("menuitem", { name: "Open downloads" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Move or remove favorite" })).toBeVisible();
});

test("blocking an uploader hides their galleries at once and can be undone", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("exviewer.settings", JSON.stringify({ galleryView: "detail" })));
  await page.goto("/");
  await card(page).click({ button: "right" });
  const item = page.getByRole("menuitem", { name: /^Block uploader / });
  const uploader = (await item.innerText()).replace("Block uploader ", "").trim();
  await expect(page.locator("main a[href^='/gallery/']").filter({ hasText: uploader })).not.toHaveCount(0);
  await item.click();
  await expect(page.locator("main a[href^='/gallery/']").filter({ hasText: uploader })).toHaveCount(0);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(card(page)).toContainText(uploader);
});

test("a tag's menu adds to or excludes from the search left on Home", async ({ page }) => {
  await page.addInitScript(() =>
    sessionStorage.getItem("exviewer.liststate.home") ??
      sessionStorage.setItem("exviewer.liststate.home", JSON.stringify({ params: {}, searchInput: "garden" })),
  );
  await page.goto(PATH);
  const tag = page.getByRole("region", { name: "Tags" }).getByRole("link", { name: "full color" });
  await tag.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Exclude from search" }).click();
  await expect(page.getByRole("combobox", { name: "Search galleries" })).toHaveValue("garden -misc:full_color");
});

test("copying a gallery's link gives its address on the site", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(PATH);
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Copy link" }).click();
  await expect(page.getByText("Link copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("https://e-hentai.org/g/1000001/486ef/");
});
