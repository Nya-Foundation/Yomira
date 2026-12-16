import { expect, test } from "@playwright/test";

const COMMENTERS =
  /archive_rat|page_turner|quiet_reader|melon_bread|exv_fan|thumbnail enjoyer/;

test.describe("gallery detail", () => {
  test("uploader link opens the first page of that uploader's galleries", async ({ page }) => {
    await page.addInitScript(() => {
      sessionStorage.setItem("exviewer.liststate.home", JSON.stringify({
        params: { search: "garden" }, searchInput: "garden", startPage: 5,
      }));
      // List rows name the uploader; grid cards do not.
      localStorage.setItem("exviewer.settings", JSON.stringify({ galleryView: "detail" }));
    });
    await page.goto("/gallery/1000001/486ef");
    await page.getByRole("link", { name: "sakura_scans", exact: true }).click();

    await expect(page.getByRole("combobox", { name: "Search galleries" })).toHaveValue("uploader:sakura_scans");
    await expect(page.locator('main a[href="/gallery/1000001/486ef"]')).toBeVisible();
    await expect(page.locator('main a[href^="/gallery/"]').filter({ hasNotText: "sakura_scans" })).toHaveCount(0);
  });
  test("detail page renders title, tag pills and comments with authors", async ({
    page,
  }) => {
    await page.goto("/");

    // open the first gallery card's detail page through the real link
    const firstCard = page.locator("main a[href^='/gallery/']").first();
    await expect(firstCard).toBeVisible({ timeout: 15_000 });
    const cardTitle = await firstCard.locator("p").first().innerText();
    await firstCard.click();

    await expect(page).toHaveURL(/\/gallery\/\d+\//);
    const title = page.getByRole("heading", { level: 2 });
    await expect(title).toHaveText(cardTitle, { timeout: 15_000 });

    // tag pills
    const tagsSection = page.getByRole("region", { name: "Tags" });
    await expect(tagsSection).toBeVisible();
    const tagPills = tagsSection.locator("a[href^='/?search=']");
    await expect
      .poll(async () => tagPills.count(), { timeout: 10_000 })
      .toBeGreaterThanOrEqual(1);

    // comments section with authors
    const commentsSection = page.getByRole("region", { name: "Comments" });
    await expect(commentsSection).toBeVisible();
    const firstComment = commentsSection.locator("li").first();
    await expect(firstComment).toBeVisible({ timeout: 10_000 });
    await expect(firstComment).toContainText(COMMENTERS);
    // mock detail page 1 always embeds this comment body
    await expect(commentsSection).toContainText(
      "Fantastic art, the composition on every page is immaculate.",
    );
  });
});

test("rating is given in half hearts out of five", async ({ page }) => {
  await page.goto("/gallery/1/abc");
  await page.getByRole("button", { name: "Rate this gallery" }).click();
  const dialog = page.getByRole("dialog");
  const slider = dialog.getByRole("slider", { name: "Rate this gallery" });
  await expect(dialog.getByText("Not rated")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Submit rating" })).toBeDisabled();
  await slider.focus();
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowLeft");
  await expect(slider).toHaveAttribute("aria-valuetext", "4.5 / 5");
  const third = await slider.locator("> span").nth(2).boundingBox();
  await page.mouse.click(third!.x + third!.width * 0.25, third!.y + third!.height / 2);
  await expect(slider).toHaveAttribute("aria-valuetext", "2.5 / 5");
  await dialog.getByRole("button", { name: "Submit rating" }).click();
  await expect(page.getByText("Your rating: 2.5 / 5").first()).toBeVisible();
});

test("an archive that costs anything is confirmed, then queued in Downloads", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("exviewer.signed_in", "1"));
  await page.goto("/gallery/1000001/486ef");
  await page.getByRole("button", { name: "Archive download" }).click();

  const dialog = page.getByRole("dialog", { name: "Archive download" });
  await expect(dialog).toContainText("Your funds: 12,480 GP · 427,020 credits");
  await dialog.getByRole("button", { name: "Download Original" }).click();
  await expect(dialog).toContainText(/Download the original archive for [\d,]+ GP\?/);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await dialog.getByRole("button", { name: "Download Original" }).click();
  await dialog.getByRole("button", { name: /^Pay / }).click();
  await expect(dialog).toBeHidden();

  await page.goto("/downloads");
  await expect(page.locator("main")).toContainText("Archive");
});
