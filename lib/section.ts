/**
 * A section plane through the live scan.
 *
 * The control picks an axis, X, Y or Z, and a distance in metres. The plane starts
 * just outside the room and moves in by that distance. Splats on the side it has
 * passed are hidden, so the equipment beyond the cut shows through. One world unit
 * is one metre, the same scale Measure and Walk use. A distance of 0 is off.
 *
 * X removes the positive-X side. Y removes what is above the plane. Z removes the
 * door side, the half toward the camera at z = 0.
 *
 * `sectionPlane` is the older view-aimed cut. The control does not use it.
 */

/** Far enough to reach the back of a short room. The axis cut uses the room's own span. */
export const SECTION_MAX_METRES = 16

/** Arrow keys step by this. A tenth of a metre is enough to peel a housing. */
export const SECTION_STEP_METRES = 0.1

/**
 * Splats within this many metres of the plane, on the side that stays, take a pale
 * cap. The shader in `splat-canvas.tsx` uses the same distance.
 */
export const SECTION_EDGE_METRES = 0.1

/** How far a scan can sit below the camera. Not a survey of the floor. */
export const SECTION_BELOW_EYE = 1.8

/** How far a scan can sit above the camera. Not a survey of the ceiling. */
export const SECTION_ABOVE_EYE = 2.2

export const SECTION_AXES = ["x", "y", "z"] as const

export type SectionAxis = (typeof SECTION_AXES)[number]

export type SectionCutState = {
  axis: SectionAxis
  /** Metres the plane has travelled into the room. 0 leaves the scan whole. */
  metres: number
}

export type SectionSpan = {
  minX: number
  maxX: number
  minY: number
  maxY: number
  minZ: number
  maxZ: number
}

export type SectionVec = { x: number; y: number; z: number }

export type SectionPlane = {
  /** Unit normal, pointing into the half that stays. */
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

/** Clamp a cut to the length of one axis. 0 and anything that is not a number are off. */
export function clampSectionMetres(metres: number, max: number) {
  if (!Number.isFinite(metres) || metres <= 0) return 0
  if (!Number.isFinite(max) || max <= 0) return 0
  return Math.round(Math.min(max, metres) * 1000) / 1000
}

/** What the slider shows. "Off" at the start, otherwise metres to one decimal. */
export function sectionValueText(metres: number, max = SECTION_MAX_METRES) {
  const value = clampSectionMetres(metres, max)
  if (value <= 0) return "Off"
  return `${value.toFixed(1)} m`
}

/** The same reading, spoken: "4.0 metres" rather than "4.0 m". */
export function sectionValueLabel(metres: number, max = SECTION_MAX_METRES) {
  const value = clampSectionMetres(metres, max)
  if (value <= 0) return "Off"
  return `${value.toFixed(1)} metres`
}

/**
 * Walls from the plan calibration, and a vertical band around the scan camera.
 * X and Z are the measured corners. Y is `SECTION_BELOW_EYE` / `SECTION_ABOVE_EYE`.
 */
export function sectionSpan(
  corners: readonly [readonly [number, number], readonly [number, number]],
  eyeY: number,
): SectionSpan {
  const [a, b] = corners
  const y = Number.isFinite(eyeY) ? eyeY : 0
  return {
    minX: Math.min(a[0], b[0]),
    maxX: Math.max(a[0], b[0]),
    minY: y - SECTION_BELOW_EYE,
    maxY: y + SECTION_ABOVE_EYE,
    minZ: Math.min(a[1], b[1]),
    maxZ: Math.max(a[1], b[1]),
  }
}

/** How far the slider can travel on `axis`, in metres. */
export function sectionTravel(span: SectionSpan, axis: SectionAxis) {
  const [min, max] =
    axis === "x" ? [span.minX, span.maxX] : axis === "y" ? [span.minY, span.maxY] : [span.minZ, span.maxZ]
  return Math.round(Math.max(0, max - min) * 1000) / 1000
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

function millimetres(value: number) {
  return Math.round(value * 1000) / 1000
}

/**
 * An axis-aligned plane `metres` in from the outside of `span`.
 * Returns null when the cut is off. The hidden half is the side already passed.
 */
export function axisSectionPlane(axis: SectionAxis, metres: number, span: SectionSpan): SectionPlane | null {
  const travel = sectionTravel(span, axis)
  const depth = clampSectionMetres(metres, travel)
  if (depth <= 0) return null
  if (axis === "x") {
    const x = millimetres(span.maxX - depth)
    return { normal: [-1, 0, 0], offset: -x }
  }
  if (axis === "y") {
    const y = millimetres(span.maxY - depth)
    return { normal: [0, -1, 0], offset: -y }
  }
  const z = millimetres(span.maxZ - depth)
  return { normal: [0, 0, -1], offset: -z }
}

/** True when `point` is on the hidden side of the plane. */
export function sectionHides(point: SectionVec, plane: SectionPlane) {
  return point.x * plane.normal[0] + point.y * plane.normal[1] + point.z * plane.normal[2] < plane.offset
}

/** Signed metres into the kept half. Negative means the point is hidden. */
export function sectionSide(point: SectionVec, plane: SectionPlane) {
  return point.x * plane.normal[0] + point.y * plane.normal[1] + point.z * plane.normal[2] - plane.offset
}

/**
 * Where a point sits relative to the cut. `cap` is the thin face on the kept
 * side, the same band the splat shader tints.
 */
export function sectionBand(
  point: SectionVec,
  plane: SectionPlane,
  edge = SECTION_EDGE_METRES,
): "hidden" | "cap" | "kept" {
  const side = sectionSide(point, plane)
  if (side < 0) return "hidden"
  if (edge > 0 && side < edge) return "cap"
  return "kept"
}

/**
 * The control starts closed. It opens by itself only for a link that carries a real cut,
 * so a plain room, or a link with the plane at zero, shows the same view as before.
 */
export function sectionOpensFor(cut: SectionCutState | null | undefined) {
  return cut != null && Number.isFinite(cut.metres) && cut.metres > 0
}

/** Closing the control puts the scan back. The axis stays, so it reopens where it was. */
export function closedSection(cut: SectionCutState): SectionCutState {
  return { axis: cut.axis, metres: 0 }
}
