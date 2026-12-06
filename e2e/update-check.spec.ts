import { expect, test } from "@playwright/test";
import { installFixture } from "../scripts/profiling/fixture.mjs";

test("a newer release is looked up once a day and announced once", async ({ page }) => {
  await page.addInitScript(installFixture);
  await page.addInitScript(() => {
    const w = window as any, original = w.__TAURI_INTERNALS__.invoke;
    w.__lookups = 0;
    w.__TAURI_INTERNALS__.invoke = async (command: string, args: any) => {
      if (command !== "update_status") return original(command, args);
      if (args.check) w.__lookups++;
      const latest = { version: "9.9.9", url: "https://github.com/Nya-Foundation/Yomira/releases/tag/v9.9.9" };
      return { current: "1.0.0", latest: args.check ? latest : null };
    };
  });
  const lookups = () => page.evaluate(() => (window as any).__lookups);
  const notice = page.getByText("Yomira 9.9.9 is available");

  await page.goto("/");
  await expect(notice).toBeVisible();
  expect(await lookups()).toBe(1);

  // The same day: the answer is remembered, GitHub is not asked again, and the notice is not repeated.
  await page.goto("/settings");
  await expect(page.getByRole("button", { name: "Download", exact: true })).toBeVisible();
  await expect(page.getByText("Yomira 9.9.9 is available")).toHaveCount(1);
  expect(await lookups()).toBe(0);
});

test("checking by hand reports an up-to-date build and a failed lookup differently", async ({ page }) => {
  await page.addInitScript(installFixture);
  await page.addInitScript(() => {
    const w = window as any, original = w.__TAURI_INTERNALS__.invoke;
    localStorage.setItem("exviewer.update-check", JSON.stringify({ at: Date.now(), latest: null }));
    w.__TAURI_INTERNALS__.invoke = async (command: string, args: any) => {
      if (command !== "update_status") return original(command, args);
      if (args.check && w.__offline) throw "update check: offline";
      return { current: "1.0.0", latest: null };
    };
  });
  await page.goto("/settings");
  await expect(page.getByText("Version 1.0.0", { exact: true })).toBeVisible();
  const check = page.getByRole("button", { name: "Check now", exact: true });
  await check.click();
  await expect(page.getByText("You have the latest version")).toBeVisible();
  await page.evaluate(() => { (window as any).__offline = true; });
  await check.click();
  await expect(page.getByText("Could not check for updates")).toBeVisible();
});
