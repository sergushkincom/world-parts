import { expect, test } from "@playwright/test"

/**
 * Split view connector on the still frame. A wide landing stays on the still,
 * so this does not need WebGL. Live 3D uses the same overlay on the object dot.
 */
test("selecting a row draws a line to the object, and another row moves it", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("radio", { name: "Split" })).toBeChecked()

  const line = page.locator("[data-split-connector]")
  await expect(line).toHaveAttribute("data-visible", "false")

  await page.locator("tr[data-part='SEL-25']").click()
  await expect(line).toHaveAttribute("data-visible", "true", { timeout: 20_000 })
  await expect(line).toHaveAttribute("data-draw", "1.000")
  await expect(line).toHaveAttribute("data-connector-part", "SEL-25")
  await expect(line).toHaveAttribute("data-connector-object", "obj-cabinet")

  await page.locator("tr[data-part='IMP-160']").click()
  await expect(page).toHaveURL(/part=IMP-160/)
  await expect(line).toHaveAttribute("data-visible", "true")
  await expect(line).toHaveAttribute("data-connector-part", "IMP-160")
  await expect(line).toHaveAttribute("data-connector-object", "obj-pump")
  await expect(line).toHaveAttribute("data-draw", "1.000")
})

test("reduced motion shows the finished line at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/")
  await page.locator("tr[data-part='SEL-25']").click()

  const line = page.locator("[data-split-connector]")
  await expect(line).toHaveAttribute("data-visible", "true", { timeout: 20_000 })
  await expect(line).toHaveAttribute("data-draw", "1.000")
})

test("clearing the selection removes the line", async ({ page }) => {
  await page.goto("/")
  await page.locator("tr[data-part='SEL-25']").click()
  const line = page.locator("[data-split-connector]")
  await expect(line).toHaveAttribute("data-visible", "true", { timeout: 20_000 })

  await page.keyboard.press("Escape")
  await expect(page).not.toHaveURL(/part=/)
  await expect(line).toHaveAttribute("data-visible", "false")
})
