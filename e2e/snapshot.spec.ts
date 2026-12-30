import { expect, test } from "@playwright/test"

/**
 * Snapshot belongs to Live 3D. Headless Chromium has no WebGL, so this spec
 * only checks that the still frame greys the button and says why. The caption
 * and the file name live in `lib/snapshot.test.ts`.
 */
test("still frame greys Snapshot and says to switch to Live 3D", async ({ page }) => {
  await page.goto("/?room=workshop")
  const snapshot = page.getByRole("button", { name: "Snapshot. Switch to Live 3D to save this view" })
  await expect(snapshot).toBeVisible()
  await expect(snapshot).toHaveAttribute("aria-disabled", "true")
})

test("the generated office greys Snapshot, because there is no splat", async ({ page }) => {
  await page.goto("/?room=office")
  const snapshot = page.getByRole("button", {
    name: "Snapshot. This room is a generated still. There is no splat.",
  })
  await expect(snapshot).toBeVisible()
  await expect(snapshot).toHaveAttribute("aria-disabled", "true")
})
