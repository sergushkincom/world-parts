/**
 * A circular loupe over Live 3D. Inside it the scan is a black-and-white
 * halftone print. The rest of the view stays as it is.
 *
 * Position is the centre, in CSS pixels of the scene. The circle stays inside
 * the view, with a small margin so the rim is not clipped.
 */

export const LENS_MARGIN_PX = 10
export const LENS_NUDGE_PX = 12
export const LENS_NUDGE_FAR_PX = 36

export type LensPoint = { x: number; y: number }

export type LensView = { width: number; height: number }

/** Diameter of the loupe. Large enough to read a machine, small enough to leave the room visible. */
export function lensDiameter(view: LensView): number {
  const side = Math.min(view.width, view.height)
  if (side <= 0) return 0
  return Math.round(Math.min(268, Math.max(148, side * 0.38)))
}

export function lensRadius(view: LensView): number {
  return lensDiameter(view) / 2
}

/** Keep the whole circle, including its rim, inside the scene. */
export function clampLens(center: LensPoint, view: LensView): LensPoint {
  const radius = lensRadius(view)
  const minX = radius + LENS_MARGIN_PX
  const minY = radius + LENS_MARGIN_PX
  const maxX = Math.max(minX, view.width - radius - LENS_MARGIN_PX)
  const maxY = Math.max(minY, view.height - radius - LENS_MARGIN_PX)
  return {
    x: Math.min(maxX, Math.max(minX, center.x)),
    y: Math.min(maxY, Math.max(minY, center.y)),
  }
}

/**
 * Opens a little left of centre, so a card on the right does not sit under the glass.
 * A narrow view still centres it.
 */
export function defaultLens(view: LensView): LensPoint {
  const x = view.width < 640 ? view.width * 0.5 : view.width * 0.4
  return clampLens({ x, y: view.height * 0.48 }, view)
}

export function nudgeLens(center: LensPoint, dx: number, dy: number, view: LensView): LensPoint {
  return clampLens({ x: center.x + dx, y: center.y + dy }, view)
}

/** True when the pointer is on the glass or its rim. */
export function lensHits(center: LensPoint, point: LensPoint, view: LensView): boolean {
  const radius = lensRadius(view) + 6
  const dx = point.x - center.x
  const dy = point.y - center.y
  return dx * dx + dy * dy <= radius * radius
}
