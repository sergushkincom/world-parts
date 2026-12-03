import { expect, test } from "@playwright/test"

/**
 * The room map on the still frame. Headless Chromium has no WebGL, so the
 * Live 3D flight is the existing focus camera, not this spec.
 */
test("room map frames an object from a click, the keyboard, and then collapses", async ({ page }) => {
  await page.goto("/?room=workshop")

  const map = page.getByRole("group", { name: "Workshop room map" })
  await expect(map).toBeVisible()
  await expect(map.getByRole("button", { name: "Fly to pump" })).toBeVisible()
  await expect(map.getByRole("button", { name: "Fly to cabinet" })).toBeVisible()

  await map.getByRole("button", { name: "Fly to pump" }).click()
  await expect(page.getByRole("region", { name: "pump card" })).toBeVisible()
  await expect(map.getByRole("button", { name: "Fly to pump" })).toHaveAttribute("aria-current", "true")

  // The card is open, so arrow keys would otherwise step the object list. The map keeps them.
  await map.getByRole("button", { name: "Fly to pump" }).focus()
  await page.keyboard.press("ArrowUp")
  await expect(map.getByRole("button", { name: "Fly to pallet" })).toBeFocused()
  await expect(page.getByRole("region", { name: "pump card" })).toBeVisible()

  await page.keyboard.press("Enter")
  await expect(page.getByRole("region", { name: "pallet card" })).toBeVisible()
  await expect(map.getByRole("button", { name: "Fly to pallet" })).toHaveAttribute("aria-current", "true")

  await page.getByRole("button", { name: "Hide room map" }).click()
  await expect(map).toBeHidden()
  const show = page.getByRole("button", { name: "Show the Workshop room map" })
  await expect(show).toBeFocused()
  await show.click()
  await expect(map).toBeVisible()
})

test("reduced motion cuts the still frame to the object", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/?room=workshop")
  await page.getByRole("button", { name: "Fly to pump" }).click()
  await expect(page.getByRole("region", { name: "pump card" })).toBeVisible()
  const scene = page.locator("[data-scene-backdrop]").first()
  await expect(scene).toBeVisible()
  const duration = await scene.evaluate((el) => getComputedStyle(el).transitionDuration)
  expect(duration).toBe("0s")
})
