import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "@playwright/test"

/** axe opens every kind of page, light and dark. Serious and critical findings fail CI. */
const routes = ["/"]
const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`accessibility, ${colorScheme}`, () => {
    for (const route of routes) {
      test(`no serious axe findings on ${route}`, async ({ page }) => {
        // Reduced motion settles the page first. Text caught mid-fade reads as low contrast.
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" })
        await page.goto(route)
        await expect(page.locator("main").first()).toBeVisible()

        const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze()
        const blocking = violations
          .filter(({ impact }) => impact === "serious" || impact === "critical")
          .map(
            ({ id, help, nodes }) =>
              `${id}: ${help} [${nodes.map((node) => node.target.join(" ")).join(", ")}]`,
          )
        expect(blocking).toEqual([])
      })
    }
  })
}
