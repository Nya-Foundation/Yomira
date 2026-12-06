import { expect, test } from "@playwright/test";

test.use({ locale: "en-US" });

test("a successful sign-in refreshes the account state in place", async ({ page }) => {
  await page.goto("/signin");
  const account = page.getByRole("link", { name: "Account / sign in" });
  await expect(account).toBeVisible();
  // Signed out: the account button shows the outline icon, not the avatar.
  await expect(account.getByText("U", { exact: true })).toHaveCount(0);

  await page
    .getByRole("textbox")
    .fill("ipb_member_id=1234567; ipb_pass_hash=abcdef0123456789");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);

  // The sidebar stays mounted across the navigation, so this only passes when
  // the session query was invalidated instead of left stale until the window
  // is focused again.
  await expect(account.getByText("U", { exact: true })).toBeVisible();
});

test("the sign-in page shows the session in use and lets it be ended or replaced", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("exviewer.signed_in", "1"));
  await page.goto("/signin");
  await expect(page.getByRole("heading", { name: "You are signed in" })).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);

  await page.getByRole("button", { name: "Use a different account" }).click();
  await expect(page.getByRole("textbox")).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
});

test("cookies the site rejects are reported as rejected", async ({ page }) => {
  await page.addInitScript(() => {
    // The native path, with a site that answers "not signed in" to the pasted session.
    (window as any).__TAURI_INTERNALS__ = {
      transformCallback: () => 0,
      unregisterCallback: () => {},
      invoke: async (command: string) => {
        if (command === "sign_in_with_cookies") throw { kind: "notSignedIn", code: 401, message: "not signed in" };
        if (command === "check_sign_in") return false;
        if (command === "plugin:store|load") return 1;
        if (command === "plugin:store|get") return [null, false];
        if (command === "image_base_url") return location.origin;
        if (command === "update_status") return { current: "1.0.0", latest: null };
        return [];
      },
    };
  });
  await page.goto("/signin");
  await page.getByRole("textbox").fill("ipb_member_id=1; ipb_pass_hash=00");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("The site did not accept these cookies");
});
