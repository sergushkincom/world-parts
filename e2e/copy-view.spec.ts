import { expect, test } from "@playwright/test"

/**
 * A copied measurement opens the room. Headless Chromium has no WebGL, so the
 * tape itself is covered by `lib/view-link.test.ts`, not by this spec.
 */
test("a copied measurement link still opens the room", async ({ page }) => {
  await page.goto("/?room=workshop&measure=0.00,0.10,-2.00,2.20,0.10,-2.00")
  await expect(page.getByRole("heading", { name: /workshop, segmented scene/i })).toBeVisible()
  await expect(page.getByRole("button", { name: "Still", exact: true })).toBeVisible()
})
