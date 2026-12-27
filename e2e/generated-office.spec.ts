import { expect, test } from "@playwright/test"

/**
 * The office is a generated still, not a scan. The plan can open it.
 * Live 3D stays off, because there is no splat. Headless Chromium has no WebGL anyway.
 */
test("the plan opens the generated office, and says it is generated", async ({ page }) => {
  await page.goto("/?view=plant")
  await expect(page.getByRole("heading", { name: /plant overview/i })).toBeVisible()

  const office = page.getByRole("button", { name: /Office, generated/ })
  await expect(office).toBeVisible()
  await office.click()

  await expect(page).toHaveURL(/room=office/)
  await expect(page.getByRole("heading", { name: /office, segmented scene/i })).toBeVisible()
  await expect(page.getByRole("img", { name: /generated office/i })).toBeVisible()
  await expect(page.getByRole("button", { name: /Live 3D\. This room is a generated still/ })).toBeVisible()
})

test("search finds the office label roll and opens the cabinet", async ({ page }) => {
  await page.goto("/?view=plant")
  const search = page.getByRole("combobox", { name: "Find a part or equipment" })
  await search.click()
  await search.fill("label roll")

  const results = page.getByRole("listbox", { name: "Search results" })
  await expect(results.getByRole("option").first()).toBeVisible({ timeout: 20_000 })
  await results.getByRole("option").filter({ hasText: /Label roll/i }).first().click()

  await expect(page).toHaveURL(/room=office/)
  await expect(page.getByRole("region", { name: /card$/ })).toBeVisible({ timeout: 20_000 })
})
