import { expect, test } from "@playwright/test"

test("a wide screen opens on the list next to the room, without the 3D download", async ({ page }) => {
  const scans: string[] = []
  page.on("request", (r) => {
    if (r.url().includes(".sog")) scans.push(r.url())
  })
  await page.goto("/")

  const room = page.getByRole("region", { name: "Selected part in its room" })
  await expect(room.getByRole("button", { name: /Open live 3D/ })).toBeVisible()
  await expect(page.getByRole("radio", { name: "Split" })).toBeChecked()
  await page.waitForLoadState("networkidle")
  expect(scans).toEqual([])

  // A chosen List survives a reload.
  await page.getByRole("radio", { name: "List" }).click()
  await expect(page).toHaveURL(/\?view=list$/)
  await page.reload()
  await expect(page.getByRole("radio", { name: "List" })).toBeChecked()
  await expect(room).toBeHidden()
})

test("a link that names a part still opens the list with its card", async ({ page }) => {
  await page.goto("/?part=SEL-25")
  await expect(page.getByRole("radio", { name: "List" })).toBeChecked()
})

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 } })
  test("opens on the list", async ({ page }) => {
    await page.goto("/")
    await expect(page.getByRole("radio", { name: "List" })).toBeChecked()
  })
})
