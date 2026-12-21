import { expect, test } from "@playwright/test"

/**
 * The view cube belongs to Live 3D. Headless Chromium has no WebGL, so this
 * spec only checks that the still frame does not show it. Face poses live in
 * `lib/view-cube.test.ts`.
 */
test("still frame does not show the view cube", async ({ page }) => {
  await page.goto("/?room=workshop")
  await expect(page.getByRole("button", { name: "Look from the front" })).toHaveCount(0)
  await expect(page.locator("[data-view-cube]")).toHaveCount(0)
})
