import { expect, test } from "@playwright/test"

/**
 * Batch scan on the plan: estimate before start, progress per room, cancel keeps
 * what was already found. Stays on the plan, so it does not need WebGL.
 */
test("scan several rooms, then cancel and keep the parts already found", async ({ page }) => {
  await page.goto("/?view=plant")
  await expect(page.getByRole("heading", { name: /plant overview/i })).toBeVisible()

  await page.getByRole("button", { name: "Scan rooms" }).click()
  const scan = page.getByRole("region", { name: "Scan rooms" })
  await expect(scan.getByRole("heading", { name: "Scan rooms" })).toBeVisible()

  // Cost before start: rooms, parts, and a rough time for the selected server.
  await expect(scan.getByText(/4 rooms · \d+ parts · about .+ on sam3/)).toBeVisible()
  await expect(scan.getByRole("checkbox", { name: /Office/ })).toBeDisabled()
  await expect(scan.getByRole("checkbox", { name: /Loading bay/ })).toBeDisabled()
  await expect(scan.getByText("needs a capture").first()).toBeVisible()

  const corridor = scan.getByRole("checkbox", { name: /Corridor/ })
  await corridor.click()
  await expect(scan.getByText(/3 rooms · \d+ parts · about .+ on sam3/)).toBeVisible()

  const start = scan.getByRole("button", { name: "Start scan" })
  await expect(start).toBeEnabled()
  await start.click()

  // The first room is the production hall. Its first part is enough to prove progress.
  await expect(scan.getByText("CLP-025")).toBeVisible()
  await expect(scan.getByRole("progressbar", { name: "Production hall scan" })).toBeVisible()

  await scan.getByRole("button", { name: "Cancel" }).click()

  await expect(scan.getByText(/Scan stopped/)).toBeVisible()
  await expect(scan.getByText("CLP-025")).toBeVisible()
  await expect(scan.getByText("Not started").first()).toBeVisible()
  await expect(scan.getByRole("button", { name: "Cancel" })).toHaveCount(0)
})
