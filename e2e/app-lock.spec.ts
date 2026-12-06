import { expect, test, type Page } from "@playwright/test";

// Once per tab: a reload must find what the app itself left behind.
const withPin = (pin: string) => (page: Page) =>
  page.addInitScript((value) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("exviewer.demo.pin", value);
    localStorage.setItem("yomira.lock", String(value.length));
  }, pin);

const unlock = async (page: Page, pin: string) => {
  await expect(lock(page)).toBeVisible();
  await page.keyboard.type(pin);
  await expect(lock(page)).toHaveCount(0);
};

const setVisible = (page: Page, visible: boolean) =>
  page.evaluate((shown) => {
    Object.defineProperty(document, "hidden", { value: !shown, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, visible);

const lock = (page: Page) => page.getByRole("dialog", { name: "Yomira is locked" });

test("a PIN set in Settings locks the app on the next start", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("tab", { name: "Privacy", exact: true }).click();
  await page.getByRole("button", { name: "Set a PIN", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Set a PIN" });
  await dialog.getByLabel(/^New PIN \(/).fill("2468");
  await dialog.getByLabel("New PIN again").fill("2469");
  await dialog.getByRole("button", { name: "Save PIN" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("The two PINs do not match");
  await dialog.getByLabel("New PIN again").fill("2468");
  await dialog.getByRole("button", { name: "Save PIN" }).click();
  await expect(page.getByRole("button", { name: "Change PIN", exact: true })).toBeVisible();
  await expect(lock(page)).toHaveCount(0);

  await page.reload();
  await expect(lock(page)).toBeVisible();
  await expect(page.getByRole("tab", { name: "Privacy", exact: true })).not.toBeVisible();

  for (const digit of "1111") await lock(page).getByRole("button", { name: digit, exact: true }).click();
  await expect(lock(page).getByRole("status")).toHaveText("Wrong PIN");
  await page.keyboard.type("2468");
  await expect(lock(page)).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Privacy", exact: true })).toBeVisible();
});

test("nothing typed on the lock screen reaches the page behind it, and it cannot be dismissed", async ({ page }) => {
  await withPin("2468")(page);
  await page.goto("/read/1/abc");
  await expect(lock(page)).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+k");
  await expect(lock(page)).toBeVisible();
  await page.keyboard.type("2468");
  await expect(lock(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/read\/1\/abc$/);
  await expect(page.getByRole("slider", { name: "Page", exact: true })).toHaveValue("0");
});

test("leaving the app locks it, unless the return is within the time allowed", async ({ page }) => {
  await withPin("2468")(page);
  await page.goto("/settings");
  await unlock(page, "2468");

  await setVisible(page, false);
  await expect(lock(page)).toBeVisible();
  await setVisible(page, true);
  await unlock(page, "2468");

  await page.getByRole("tab", { name: "Privacy", exact: true }).click();
  await page.getByRole("combobox", { name: "Lock after leaving the app" }).selectOption("60");
  await setVisible(page, false);
  await expect(lock(page)).toBeVisible();
  await setVisible(page, true);
  await expect(lock(page)).toHaveCount(0);
});

test("turning the lock off asks for the PIN", async ({ page }) => {
  await withPin("2468")(page);
  await page.goto("/settings");
  await unlock(page, "2468");
  await page.getByRole("tab", { name: "Privacy", exact: true }).click();
  await page.getByRole("button", { name: "Turn off", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Turn off app lock" });
  await dialog.getByLabel("Current PIN").fill("0000");
  await dialog.getByRole("button", { name: "Turn off" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Wrong PIN");
  await dialog.getByLabel("Current PIN").fill("2468");
  await dialog.getByRole("button", { name: "Turn off" }).click();
  await expect(page.getByRole("button", { name: "Set a PIN", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("tab", { name: "Privacy", exact: true })).toBeVisible();
  await expect(lock(page)).toHaveCount(0);
});

test.describe("on a phone build", () => {
  test.use({ userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36" });

  const native = async (page: Page, answers: Record<string, unknown>) => {
    const { installFixture } = await import("../scripts/profiling/fixture.mjs");
    await page.addInitScript(installFixture);
    await page.addInitScript((replies) => {
      const w = window as any, original = w.__TAURI_INTERNALS__.invoke;
      w.__asked = [];
      w.__TAURI_INTERNALS__.invoke = async (command: string, args: any) => {
        if (!(command in replies)) return original(command, args);
        w.__asked.push(command);
        const reply = replies[command];
        if (reply === "reject") throw new Error("cancelled");
        return reply;
      };
    }, answers);
  };

  test("a fingerprint or face unlocks it, once asked", async ({ page }) => {
    await native(page, {
      app_lock_status: { length: 4, retryAfterSecs: 0 },
      "plugin:biometric|status": { isAvailable: true, biometryType: 1 },
      "plugin:biometric|authenticate": null,
    });
    await page.addInitScript(() => {
      localStorage.setItem("yomira.lock", "4");
      localStorage.setItem("profile-settings", JSON.stringify({ lockBiometric: true }));
    });
    await page.goto("/downloads");
    await expect(page.getByRole("button", { name: "New label", exact: true })).toBeVisible();
    await expect(lock(page)).toHaveCount(0);
    expect(await page.evaluate(() => (window as any).__asked.filter((c: string) => c.endsWith("authenticate")).length)).toBe(1);
  });

  test("a cancelled prompt leaves the PIN, and a wait is counted down", async ({ page }) => {
    await native(page, {
      app_lock_status: { length: 4, retryAfterSecs: 42 },
      "plugin:biometric|status": { isAvailable: true, biometryType: 1 },
      "plugin:biometric|authenticate": "reject",
    });
    await page.addInitScript(() => {
      localStorage.setItem("yomira.lock", "4");
      localStorage.setItem("profile-settings", JSON.stringify({ lockBiometric: true }));
    });
    await page.goto("/downloads");
    await expect(lock(page)).toBeVisible();
    await expect(lock(page).getByRole("status")).toHaveText(/^Try again in 4[012] s$/);
    await expect(lock(page).getByRole("button", { name: "5", exact: true })).toBeDisabled();
    await page.keyboard.type("1234");
    await expect(lock(page).getByRole("img")).toHaveAccessibleName("0 of 4 digits entered");
    await expect(lock(page).getByRole("button", { name: "Fingerprint or face unlock" })).toBeEnabled();
  });
});
