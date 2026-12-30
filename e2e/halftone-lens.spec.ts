import { expect, test } from "@playwright/test"

/**
 * The lens belongs to Live 3D. Headless Chromium has no WebGL, so this spec
 * only checks that the still frame keeps the control greyed and does not
 * show the loupe. Place and clamp live in `lib/halftone-lens.test.ts`.
 */
test("still frame greys the lens and does not show the loupe", async ({ page }) => {
  await page.goto("/?room=workshop")
  await expect(page.getByRole("button", { name: /Lens\. Switch to Live 3D to use the lens/ })).toBeVisible()
  await expect(page.locator("[data-halftone-lens]")).toHaveCount(0)
})
