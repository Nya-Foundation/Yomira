import { expect, test } from "@playwright/test";

test("the reader goes fullscreen from its toolbar and leaves it on exit", async ({ page }) => {
  await page.goto("/read/1/abc");
  const enter = page.getByRole("button", { name: "Fullscreen", exact: true });
  await enter.click();
  await expect(page.getByRole("button", { name: "Exit fullscreen", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.fullscreenElement !== null)).toBe(true);

  await page.getByRole("button", { name: "Go back", exact: true }).click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement !== null)).toBe(false);
});

test.describe("keeping the screen on", () => {
  const countLocks = () => {
    const w = window as any;
    w.__locks = { taken: 0, released: 0 };
    Object.defineProperty(navigator, "wakeLock", {
      value: {
        request: async () => {
          w.__locks.taken++;
          return { release: async () => { w.__locks.released++; } };
        },
      },
    });
  };
  const locks = (page: import("@playwright/test").Page) => page.evaluate(() => (window as any).__locks);
  // Development mode mounts effects twice, so what counts is how many locks are still held.
  const held = (page: import("@playwright/test").Page) =>
    page.evaluate(() => (window as any).__locks.taken - (window as any).__locks.released);

  test("the reader holds a wake lock while it is open", async ({ page }) => {
    await page.addInitScript(countLocks);
    await page.goto("/");
    expect(await locks(page)).toEqual({ taken: 0, released: 0 });
    await page.goto("/read/1/abc");
    await expect.poll(() => held(page)).toBe(1);
    await page.getByRole("button", { name: "Go back", exact: true }).click();
    await expect.poll(() => held(page)).toBe(0);
  });

  test("the setting turns it off", async ({ page }) => {
    await page.addInitScript(countLocks);
    await page.addInitScript(() => localStorage.setItem("exviewer.settings", JSON.stringify({ readerKeepAwake: false })));
    await page.goto("/read/1/abc");
    await expect(page.getByRole("slider", { name: "Page", exact: true })).toBeVisible();
    expect(await locks(page)).toEqual({ taken: 0, released: 0 });
  });
});

test("a desktop build asks its window for fullscreen, by button or F11", async ({ page }) => {
  const { installFixture } = await import("../scripts/profiling/fixture.mjs");
  await page.addInitScript(installFixture);
  await page.goto("/read/1/fixture?source=download");
  const calls = () => page.evaluate(() => (window as any).__profileCalls["plugin:window|set_fullscreen"] ?? 0);
  await page.getByRole("button", { name: "Fullscreen", exact: true }).click();
  await expect(page.getByRole("button", { name: "Exit fullscreen", exact: true })).toBeVisible();
  await page.keyboard.press("F11");
  await expect(page.getByRole("button", { name: "Fullscreen", exact: true })).toBeVisible();
  expect(await calls()).toBe(2);
});

test("F11 makes the window fullscreen from any screen, and the reader leaves that alone", async ({ page }) => {
  const { installFixture } = await import("../scripts/profiling/fixture.mjs");
  await page.addInitScript(installFixture);
  await page.goto("/downloads");
  await expect(page.getByRole("button", { name: "New label", exact: true })).toBeVisible();
  const calls = () => page.evaluate(() => (window as any).__profileCalls["plugin:window|set_fullscreen"] ?? 0);
  await page.keyboard.press("F11");
  await expect.poll(calls).toBe(1);

  await page.goto("/read/1/fixture?source=download");
  await expect(page.getByRole("slider", { name: "Page", exact: true })).toBeVisible();
  const before = await calls();
  await page.getByRole("button", { name: "Go back", exact: true }).click();
  await expect(page).toHaveURL(/\/downloads$/);
  expect(await calls()).toBe(before);
});
