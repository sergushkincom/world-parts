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

for (const width of [1280, 1360, 1440]) {
  test(`the list next to the room shows every column at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto("/")
    const table = page.getByRole("table")
    await expect(table).toBeVisible()
    // How far the table runs past the box that scrolls it.
    const cut = await table.evaluate((el) => {
      let box = el.parentElement!
      while (box.parentElement && getComputedStyle(box).overflowX === "visible") box = box.parentElement
      return el.getBoundingClientRect().right - box.getBoundingClientRect().right
    })
    expect(cut).toBeLessThanOrEqual(0)
  })
}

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
