/**
 * Split view: a thin line from the selected table row, across the divider, to the
 * highlighted object in the scan. Colour already links the two; the line makes the
 * pair obvious in a screenshot.
 *
 * The line waits until the camera has arrived, then draws itself. A later row
 * keeps the finished line and moves it. A room with no scan draws nothing.
 * Reduced motion shows the finished line at once.
 */

export type ConnectorPoint = { x: number; y: number }

/** How long the line takes to reach the object. Same window as the measure tape. */
export const CONNECTOR_DRAW_MS = 560

/** Object marker travel under this, in CSS pixels, counts as the camera holding still. */
export const CONNECTOR_STABLE_PX = 1.25

/** How long the marker must hold still before the line starts. */
export const CONNECTOR_STABLE_MS = 90

/**
 * Cubic ease-out. The line leaves the row quickly and settles on the object.
 * 0 and 1 stay put; anything past either end clamps.
 */
export function easeOut(t: number) {
  if (!Number.isFinite(t)) return 1
  const x = t < 0 ? 0 : t > 1 ? 1 : t
  return 1 - (1 - x) ** 3
}

/**
 * How far the line has reached, from 0 when the camera arrives to 1 when it meets the object.
 * Reduced motion is already there: the finished line, with no frames in between.
 */
export function connectorProgress(elapsedMs: number, reducedMotion: boolean, durationMs = CONNECTOR_DRAW_MS) {
  if (reducedMotion) return 1
  if (!Number.isFinite(durationMs) || durationMs <= 0) return 1
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0
  if (elapsedMs >= durationMs) return 1
  return easeOut(elapsedMs / durationMs)
}

/** A scan, or the generated office still. The loading bay has neither, so it draws no line. */
export function connectorHasScan(hasScene: boolean) {
  return hasScene
}

export function connectorReady(args: {
  hasScan: boolean
  part: string | null
  objectId: string | null
  rowVisible: boolean
  objectVisible: boolean
}) {
  return Boolean(args.hasScan && args.part && args.objectId && args.rowVisible && args.objectVisible)
}

/** True when the marker has stayed within `CONNECTOR_STABLE_PX` of `prev`. */
export function markerHeldStill(prev: ConnectorPoint | null, next: ConnectorPoint, slop = CONNECTOR_STABLE_PX) {
  if (!prev) return false
  const dx = next.x - prev.x
  const dy = next.y - prev.y
  return dx * dx + dy * dy <= slop * slop
}

/**
 * Wide layout: leave the right edge of the row, meet the object.
 * Stacked layout: leave the top of the row, toward the scan above.
 */
export function rowAnchor(
  row: { left: number; top: number; right: number; bottom: number },
  pane: { left: number; top: number },
  stacked: boolean,
): ConnectorPoint {
  if (stacked) {
    return { x: (row.left + row.right) / 2 - pane.left, y: row.top - pane.top }
  }
  return { x: row.right - pane.left, y: (row.top + row.bottom) / 2 - pane.top }
}

export function objectAnchor(
  marker: { left: number; top: number; right: number; bottom: number },
  pane: { left: number; top: number },
): ConnectorPoint {
  return {
    x: (marker.left + marker.right) / 2 - pane.left,
    y: (marker.top + marker.bottom) / 2 - pane.top,
  }
}

export function rectVisible(
  rect: { left: number; top: number; right: number; bottom: number; width: number; height: number },
  clip: { left: number; top: number; right: number; bottom: number },
) {
  if (rect.width < 1 || rect.height < 1) return false
  return rect.right > clip.left && rect.left < clip.right && rect.bottom > clip.top && rect.top < clip.bottom
}

/**
 * A cubic that leaves the row along the layout axis and arrives at the object
 * along the same axis, so the stroke crosses the divider cleanly.
 */
export function connectorPath(from: ConnectorPoint, to: ConnectorPoint, stacked: boolean) {
  if (stacked) {
    const midY = (from.y + to.y) / 2
    return `M ${from.x} ${from.y} C ${from.x} ${midY}, ${to.x} ${midY}, ${to.x} ${to.y}`
  }
  const midX = (from.x + to.x) / 2
  return `M ${from.x} ${from.y} C ${midX} ${from.y}, ${midX} ${to.y}, ${to.x} ${to.y}`
}

/** Point a fraction of the way along the same cubic, for the drawing tip. */
export function pointOnConnector(from: ConnectorPoint, to: ConnectorPoint, stacked: boolean, t: number): ConnectorPoint {
  const u = !Number.isFinite(t) ? 1 : t < 0 ? 0 : t > 1 ? 1 : t
  const p1 = stacked ? { x: from.x, y: (from.y + to.y) / 2 } : { x: (from.x + to.x) / 2, y: from.y }
  const p2 = stacked ? { x: to.x, y: (from.y + to.y) / 2 } : { x: (from.x + to.x) / 2, y: to.y }
  const mt = 1 - u
  return {
    x: mt ** 3 * from.x + 3 * mt ** 2 * u * p1.x + 3 * mt * u ** 2 * p2.x + u ** 3 * to.x,
    y: mt ** 3 * from.y + 3 * mt ** 2 * u * p1.y + 3 * mt * u ** 2 * p2.y + u ** 3 * to.y,
  }
}
