import type { CameraPose } from "@/lib/data"
import type { MeasurePoint } from "@/lib/measure"
import type { SectionAxis, SectionCutState } from "@/lib/section"
import type { LocomotionMode } from "@/lib/walk"

/** Farther than any room, so a pasted `cam` or cut cannot send the view into nowhere. */
const LIMIT = 80

const AXES: readonly SectionAxis[] = ["x", "y", "z"]

function round2(n: number) {
  return (Math.round(n * 100) / 100).toFixed(2)
}

/** `px,py,pz,tx,ty,tz`, two decimals. Position is where the camera stands, target is where it looks. */
export function formatCamera(pose: CameraPose): string {
  return [...pose.position, ...pose.target].map(round2).join(",")
}

/**
 * The `cam` query value, or null when it is missing or not a camera.
 * Six finite numbers, inside the room's neighbourhood, with a real look direction.
 */
export function parseCamera(raw: string | null | undefined): CameraPose | null {
  if (!raw) return null
  const parts = raw.split(",")
  if (parts.length !== 6) return null
  const nums = parts.map((part) => Number(part.trim()))
  if (nums.some((n) => !Number.isFinite(n) || Math.abs(n) > LIMIT)) return null
  const [px, py, pz, tx, ty, tz] = nums as [number, number, number, number, number, number]
  const dx = tx - px
  const dy = ty - py
  const dz = tz - pz
  if (dx * dx + dy * dy + dz * dz < 1e-6) return null
  return { position: [px, py, pz], target: [tx, ty, tz] }
}

/** `orbit` or `walk`. Anything else is not a mode, and an old link has neither. */
export function parseMove(raw: string | null | undefined): LocomotionMode | null {
  if (!raw) return null
  const value = raw.trim().toLowerCase()
  if (value === "orbit" || value === "walk") return value
  return null
}

/**
 * `axis,metres`, two decimals. The axis is the plane. The metres are how far it has
 * travelled in from the outside of the room. Zero is off, and still names the axis.
 */
export function formatCut(cut: SectionCutState): string {
  const metres = Number.isFinite(cut.metres) && cut.metres > 0 ? Math.min(cut.metres, LIMIT) : 0
  const axis = AXES.includes(cut.axis) ? cut.axis : "z"
  return `${axis},${round2(metres)}`
}

/**
 * The `cut` query value, or null when it is missing or not a cut.
 * `z,4.20` is a plane. `z,0.00` is off. A missing value is an old link: the scan stays whole.
 */
export function parseCut(raw: string | null | undefined): SectionCutState | null {
  if (!raw) return null
  const parts = raw.split(",")
  if (parts.length !== 2) return null
  const axis = parts[0]?.trim().toLowerCase()
  if (!axis || !AXES.includes(axis as SectionAxis)) return null
  const metres = Number(parts[1]?.trim())
  if (!Number.isFinite(metres) || metres < 0 || metres > LIMIT) return null
  return { axis: axis as SectionAxis, metres: Math.round(metres * 100) / 100 }
}

/** A finished tape: two points, each `x,y,z`. */
export type MeasureTape = readonly [MeasurePoint, MeasurePoint]

function pointOf(x: number, y: number, z: number): MeasurePoint {
  return { x, y, z }
}

/** `ax,ay,az,bx,by,bz`, two decimals. The two ends of the tape, in world units. */
export function formatMeasure(tape: MeasureTape): string {
  const [a, b] = tape
  return [a.x, a.y, a.z, b.x, b.y, b.z].map(round2).join(",")
}

/**
 * The `measure` query value, or null when it is missing or not a tape.
 * Six finite numbers, inside the room's neighbourhood. A missing value is an older link.
 */
export function parseMeasure(raw: string | null | undefined): MeasureTape | null {
  if (!raw) return null
  const parts = raw.split(",")
  if (parts.length !== 6) return null
  const nums = parts.map((part) => Number(part.trim()))
  if (nums.some((n) => !Number.isFinite(n) || Math.abs(n) > LIMIT)) return null
  const [ax, ay, az, bx, by, bz] = nums as [number, number, number, number, number, number]
  return [pointOf(ax, ay, az), pointOf(bx, by, bz)]
}
