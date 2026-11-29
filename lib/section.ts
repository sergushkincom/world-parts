/**
 * A section plane through the live scan.
 *
 * The slider chooses a depth in metres along the camera's view. Splats closer than
 * that plane are hidden, so equipment behind the front shows through. One world unit
 * is one metre, the same scale Measure and Walk use.
 *
 * The plane is aimed when the depth changes, then left where it is, so looking
 * around shows the cut from the side. A depth of 0 is off.
 */

/** Far enough to reach the back of every scanned room, which is about 12 m. */
export const SECTION_MAX_METRES = 16

/** Arrow keys step by this. A tenth of a metre is enough to peel a housing. */
export const SECTION_STEP_METRES = 0.1

export type SectionVec = { x: number; y: number; z: number }

export type SectionPlane = {
  /** Unit normal, pointing into the half that stays (away from the camera). */
  normal: [number, number, number]
  /** A point is hidden when dot(point, normal) is below this. */
  offset: number
}

export function clampSectionDepth(depth: number) {
  if (!Number.isFinite(depth) || depth <= 0) return 0
  const clamped = Math.min(SECTION_MAX_METRES, depth)
  const stepped = Math.round(clamped / SECTION_STEP_METRES) * SECTION_STEP_METRES
  return Math.round(stepped * 1000) / 1000
}

/** What the slider shows. "Off" at the start, otherwise metres to one decimal. */
export function sectionValueText(depth: number) {
  const metres = clampSectionDepth(depth)
  if (metres <= 0) return "Off"
  return `${metres.toFixed(1)} m`
}

/** The same reading, spoken: "4.0 metres" rather than "4.0 m". */
export function sectionValueLabel(depth: number) {
  const metres = clampSectionDepth(depth)
  if (metres <= 0) return "Off"
  return `${metres.toFixed(1)} metres`
}

/**
 * The plane `depthMetres` in front of the camera, facing along `forward`.
 * Returns null when the cut is off or the camera is not looking anywhere.
 */
export function sectionPlane(camera: SectionVec, forward: SectionVec, depthMetres: number): SectionPlane | null {
  const depth = clampSectionDepth(depthMetres)
  if (depth <= 0) return null
  const len = Math.hypot(forward.x, forward.y, forward.z)
  if (!(len > 1e-8)) return null
  const nx = forward.x / len
  const ny = forward.y / len
  const nz = forward.z / len
  return {
    normal: [nx, ny, nz],
    offset: nx * camera.x + ny * camera.y + nz * camera.z + depth,
  }
}

/** True when `point` is on the camera side of the plane, the half the scan hides. */
export function sectionHides(point: SectionVec, plane: SectionPlane) {
  return point.x * plane.normal[0] + point.y * plane.normal[1] + point.z * plane.normal[2] < plane.offset
}
