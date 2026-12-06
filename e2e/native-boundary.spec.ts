import { expect, test } from "@playwright/test";
import { installFixture } from "../scripts/profiling/fixture.mjs";

test("native offline reading refreshes on download events and does no idle polling", async ({ page }) => {
  await page.addInitScript(installFixture);
  const requests: string[] = [];
  page.on("request", request => requests.push(request.url()));
  await page.goto("/read/1/fixture?source=download");
  await expect(page.getByRole("status").filter({ hasText: "240 of 240 pages saved" })).toBeVisible();
  const calls = () => page.evaluate(() => (window as unknown as { __profileCalls: Record<string, number> }).__profileCalls.get_downloaded_gallery);
  const initial = await calls();
  await page.waitForTimeout(5200); // Deliberately exceeds the former five-second polling interval.
  expect(await calls()).toBe(initial);
  await page.evaluate(() => (window as unknown as { __profileEmit: (event: string) => void }).__profileEmit("download://changed"));
  await expect.poll(calls).toBe(initial + 1);
  expect(requests.some(url => /\/src\/lib\/mock(?:\.ts|\/)/.test(url))).toBe(false);

  await page.getByRole("button", { name: "Go back", exact: true }).click();
  await expect(page).toHaveURL(/\/downloads$/);
  await expect(page.getByRole("button", { name: "New label", exact: true })).toBeVisible();
  const afterLeaving = await calls();
  await page.evaluate(() => (window as unknown as { __profileEmit: (event: string) => void }).__profileEmit("download://changed"));
  expect(await calls()).toBe(afterLeaving);
});

test("preview paging follows the site's page count and asks only for pages it lacks", async ({ page }) => {
  await page.addInitScript(installFixture);
  await page.addInitScript(() => {
    const w = window as any, original = w.__TAURI_INTERNALS__.invoke;
    // 100 images at 40 previews a page: three preview pages, not five.
    const previews = (start: number, length: number) =>
      Array.from({ length }, (_, i) => ({ index: start + i, thumb: "", width: 100, height: 140, offsetX: 0 }));
    w.__TAURI_INTERNALS__.invoke = async (command: string, args: any) => {
      w.__profileCalls[command] = (w.__profileCalls[command] ?? 0) + 1;
      if (command === "get_gallery_detail") {
        return {
          gid: 7, token: "fixture", title: "Preview paging", titleJpn: null, category: "Manga", uploader: "fixture",
          posted: 1700000000, pages: 100, rating: 4, ratedCount: 1, favorited: 0, language: "English", thumb: "",
          size: 0, torrentCount: 0, fileCount: 100, tags: [], comments: [], commentCount: 0, hasMoreComments: false,
          previewSet: { gid: 7, previews: previews(0, 40), pages: 3 }, isFavorited: false, favoriteSlot: -1, myRating: 0,
        };
      }
      if (command === "get_preview_set") return previews(args.index * 40, args.index === 2 ? 20 : 40);
      if (command === "record_history") return null;
      if (command === "tag_db_status") return { available: false, version: "", entryCount: 0 };
      w.__profileCalls[command]--;
      return original(command, args);
    };
  });
  await page.goto("/gallery/7/fixture");
  const previews = page.getByRole("region", { name: "Previews" });
  await expect(previews.getByRole("link", { name: "Page 40", exact: true })).toBeVisible();
  await expect(previews.getByRole("button", { name: /^Preview group \d+$/ })).toHaveCount(3);
  const calls = () => page.evaluate(() => (window as any).__profileCalls);
  expect((await calls()).get_preview_set ?? 0).toBe(0);

  await previews.getByRole("button", { name: "Preview group 3" }).click();
  await expect(previews.getByRole("link", { name: "Page 100", exact: true })).toBeVisible();
  expect(await calls()).toMatchObject({ get_preview_set: 1, get_gallery_detail: 1 });
});

test("a preview is cut out of the sheet it shares with other pages", async ({ page }) => {
  await page.addInitScript(installFixture);
  await page.addInitScript(() => {
    const w = window as any, original = w.__TAURI_INTERNALS__.invoke;
    const sheet = "http://127.0.0.1:9/sheet.svg";
    w.__TAURI_INTERNALS__.invoke = async (command: string, args: any) => {
      if (command === "get_gallery_detail") {
        return {
          gid: 8, token: "fixture", title: "Sheet", titleJpn: null, category: "Manga", uploader: "fixture",
          posted: 1700000000, pages: 2, rating: 1.5, ratedCount: 3, favorited: 0, language: "English", thumb: "",
          size: 0, torrentCount: 0, fileCount: 2, tags: [], comments: [], commentCount: 0, hasMoreComments: false,
          previewSet: {
            gid: 8, pages: 1,
            previews: [0, 1].map((index) => ({ index, thumb: sheet, width: 200, height: 280, offsetX: index * 200 })),
          },
          isFavorited: false, favoriteSlot: -1, myRating: 0,
        };
      }
      if (command === "record_history") return null;
      if (command === "tag_db_status") return { available: false, version: "", entryCount: 0 };
      return original(command, args);
    };
  });
  await page.route("http://127.0.0.1:9/sheet.svg", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="280"><rect width="200" height="280" fill="#c33"/><rect x="200" width="200" height="280" fill="#36c"/></svg>',
    }),
  );
  await page.goto("/gallery/8/fixture");
  const second = page.getByRole("region", { name: "Previews" }).getByRole("link", { name: "Page 2", exact: true });
  const image = second.getByRole("img");
  await expect(image).toHaveJSProperty("naturalWidth", 400);
  const tile = (await second.boundingBox())!;
  await expect.poll(async () => {
    const box = (await image.boundingBox())!;
    return [Math.round(box.width / tile.width), Math.round((tile.x - box.x) / tile.width)];
  }).toEqual([2, 1]);
});
