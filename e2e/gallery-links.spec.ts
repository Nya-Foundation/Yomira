import { expect, test, type Page } from "@playwright/test";

const LINK = "https://exhentai.org/g/1000001/0a1b2c3d4e/";
const PATH = "/gallery/1000001/0a1b2c3d4e";

/** Stands in for the interface MainActivity.kt gives the page. */
const installAndroid = (page: Page, opened: string | null = null) =>
  page.addInitScript((link) => {
    const calls: unknown[][] = [];
    let pending = link;
    Object.assign(window, {
      androidCalls: calls,
      openLink: (next: string) => { pending = next; window.dispatchEvent(new Event("yomira:open")); },
      YomiraAndroid: {
        takeLink: () => { const taken = pending; pending = null; return taken; },
        share: (...args: unknown[]) => calls.push(["share", ...args]),
        browse: (...args: unknown[]) => calls.push(["browse", ...args]),
        hideInRecents: (...args: unknown[]) => calls.push(["hideInRecents", ...args]),
      },
    });
  }, opened);

const calls = (page: Page, name: string) =>
  page.evaluate((name) => (window as any).androidCalls.filter((call: unknown[]) => call[0] === name), name);
const openLink = (page: Page, text: string) => page.evaluate((text) => (window as any).openLink(text), text);

test("a gallery link opens the gallery from the search box, the command palette and a comment", async ({ page }) => {
  await page.goto("/");
  const search = page.getByRole("combobox", { name: "Search galleries" });
  await search.fill(LINK);
  await expect(page).toHaveURL(PATH);
  await page.goBack();
  await expect(search).toHaveValue("");

  await page.keyboard.press("Control+k");
  await page.keyboard.insertText(LINK);
  await page.getByRole("button", { name: "Open this gallery" }).click();
  await expect(page).toHaveURL(PATH);

  await page.getByRole("link", { name: "this one" }).click();
  await expect(page).toHaveURL("/gallery/1000014/0a1b2c3d4e");
});

test("Android opens links the app is started with or sent", async ({ page }) => {
  await installAndroid(page, LINK);
  await page.goto("/");
  await expect(page).toHaveURL(PATH);

  await page.keyboard.press("Control+k");
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await openLink(page, "A shared title\nhttps://e-hentai.org/g/1000014/0a1b2c3d4e/");
  await expect(page).toHaveURL("/gallery/1000014/0a1b2c3d4e");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await openLink(page, "https://example.org/");
  await expect(page.getByText("There is no gallery link in what you shared")).toBeVisible();
  await expect(page).toHaveURL("/gallery/1000014/0a1b2c3d4e");
});

test("Android shares a gallery, opens it in a browser, and hides a PIN-locked app from recent apps", async ({ page }) => {
  await installAndroid(page);
  await page.goto("/gallery/1000001/486ef");
  for (const item of ["Share", "Open in browser"]) {
    await page.getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name: item }).click();
  }
  const link = "https://e-hentai.org/g/1000001/486ef/";
  expect(await calls(page, "share")).toEqual([["share", link, expect.any(String)]]);
  expect(await calls(page, "browse")).toEqual([["browse", link]]);
  expect((await calls(page, "hideInRecents")).at(-1)).toEqual(["hideInRecents", false]);

  await page.evaluate(() => {
    localStorage.setItem("exviewer.demo.pin", "2468");
    localStorage.setItem("yomira.lock", "4");
  });
  await page.reload();
  await expect.poll(async () => (await calls(page, "hideInRecents")).at(-1)).toEqual(["hideInRecents", true]);
});
