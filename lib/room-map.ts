import { PLAN_CALIBRATION, SCENE, worldOf, type Point, type RoomId } from "@/lib/data"
import { STILL_CAMERA } from "@/lib/splat-mask"
import { bounds, centroid } from "@/lib/geometry"
import type { CameraView } from "@/lib/minimap"

/**
 * Top-down room map: each object is a flat shape on the floor, and the camera is a dot with a view cone.
 *
 * A hand-measured pose, or a centre lifted from the splats, is the position. Without one, the still-frame
 * mask is sketched into the room: left stays left, and higher in the picture sits farther from the door.
 * That sketch is not a survey. The cone is the same floor wedge as `conePath` in `lib/minimap.ts`, in metres.
 *
 * The on-screen width of a mask uses the same projection as `widthAt` in `lib/splat-mask.ts`.
 */

export type FloorPoint = { x: number; z: number }

export type RoomBox = { minX: number; maxX: number; minZ: number; maxZ: number }

export type Footprint = { id: string; name: string; x: number; z: number; w: number; d: number }

export type MapSource = { id: string; name: string; polygon: Point[] | null }

export type MapFrame = {
  box: RoomBox
  /** SVG viewBox. A long thin room is padded on x so the card stays wide enough to tap. */
  view: { x: number; y: number; w: number; h: number }
  width: number
  height: number
  /** World metres per CSS pixel. Uniform, so the cone keeps its angle. */
  metresPerPx: number
}

/** Drawing box. The long side of a room stops at `maxH`; the card is at least `minW` wide. */
export const ROOM_MAP_LIMITS = { maxW: 176, maxH: 148, minW: 96 } as const

/** Smallest shape, in metres. A tap target in the component can still be larger on screen. */
const MIN_METRES = 0.35
const MAX_ROOM_FRACTION = 0.38

const TAN = Math.tan(((STILL_CAMERA.fovY / 2) * Math.PI) / 180)
const PX_PER_RAD_Y = SCENE.height / 2 / TAN

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function calibratedBox(roomId: RoomId): RoomBox | null {
  const cal = PLAN_CALIBRATION[roomId]
  if (!cal) return null
  const [a, b] = cal.world
  return {
    minX: Math.min(a[0], b[0]),
    maxX: Math.max(a[0], b[0]),
    minZ: Math.min(a[1], b[1]),
    maxZ: Math.max(a[1], b[1]),
  }
}

export function mapFrame(box: RoomBox, limits = ROOM_MAP_LIMITS): MapFrame {
  const spanX = box.maxX - box.minX
  const spanZ = box.maxZ - box.minZ
  const scale = Math.min(limits.maxW / spanX, limits.maxH / spanZ)
  let viewW = spanX
  if (spanX * scale < limits.minW) viewW = limits.minW / scale
  const midX = (box.minX + box.maxX) / 2
  return {
    box,
    view: { x: midX - viewW / 2, y: box.minZ, w: viewW, h: spanZ },
    width: viewW * scale,
    height: spanZ * scale,
    metresPerPx: 1 / scale,
  }
}

function fitSpan(metres: number, roomSpan: number) {
  return clamp(metres, MIN_METRES, Math.max(MIN_METRES, roomSpan * MAX_ROOM_FRACTION))
}

/** Metres across a still-frame mask at `depth` from the door camera. */
function maskWidth(polygon: Point[], depth: number) {
  return (bounds(polygon).width / PX_PER_RAD_Y) * Math.max(depth, 0.4)
}

function settle(x: number, z: number, w: number, d: number, box: RoomBox) {
  const spanX = box.maxX - box.minX
  const spanZ = box.maxZ - box.minZ
  const hw = Math.min(w / 2, Math.max(0.05, spanX / 2 - 0.04))
  const hd = Math.min(d / 2, Math.max(0.05, spanZ / 2 - 0.04))
  return {
    x: clamp(x, box.minX + hw, box.maxX - hw),
    z: clamp(z, box.minZ + hd, box.maxZ - hd),
    w: hw * 2,
    d: hd * 2,
  }
}

function fromWorld(polygon: Point[] | null, x: number, z: number, box: RoomBox) {
  const span = Math.min(box.maxX - box.minX, box.maxZ - box.minZ)
  const depth = Math.max(0.4, -z)
  const side = fitSpan(polygon ? maskWidth(polygon, depth) : MIN_METRES, span)
  return settle(x, z, side, side * 0.85, box)
}

/** Left of the still stays left. Higher in the picture is farther from the door (smaller z). */
function fromStill(polygon: Point[], box: RoomBox) {
  const c = centroid(polygon)
  const b = bounds(polygon)
  const spanX = box.maxX - box.minX
  const spanZ = box.maxZ - box.minZ
  const padX = spanX * 0.12
  const padZ = spanZ * 0.08
  const nx = c[0] / SCENE.width
  const ny = c[1] / SCENE.height
  const x = box.minX + padX + nx * (spanX - padX * 2)
  const z = box.minZ + padZ + ny * (spanZ - padZ * 2)
  const w = fitSpan((b.width / SCENE.width) * spanX * 2.4, spanX)
  const d = fitSpan((b.height / SCENE.height) * spanZ * 1.5, spanZ)
  return settle(x, z, w, d, box)
}

function footprintFor(
  object: MapSource,
  box: RoomBox,
  pose: [number, number, number] | undefined,
  anchor: FloorPoint | undefined,
): Footprint | null {
  const placed = anchor
    ? fromWorld(object.polygon, anchor.x, anchor.z, box)
    : pose
      ? fromWorld(object.polygon, pose[0], pose[2], box)
      : object.polygon
        ? fromStill(object.polygon, box)
        : null
  if (!placed) return null
  return { id: object.id, name: object.name, ...placed }
}

export function roomFootprints(
  roomId: RoomId,
  objects: readonly MapSource[],
  anchors: Record<string, FloorPoint> = {},
): { box: RoomBox; marks: Footprint[] } | null {
  const box = calibratedBox(roomId)
  if (!box) return null
  const poses = worldOf(roomId).poses
  const marks: Footprint[] = []
  for (const object of objects) {
    const mark = footprintFor(object, box, poses[object.id]?.target, anchors[object.id])
    if (mark) marks.push(mark)
  }
  marks.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
  return { box, marks }
}

/** Apex, then the left and right edges, in world (x, z). `length` is metres along the floor. */
export function roomConePoints(view: CameraView, length: number): [Point, Point, Point] {
  const edge = (sign: number): Point => {
    const a = (sign * view.hfov) / 2
    const dx = view.fx * Math.cos(a) - view.fz * Math.sin(a)
    const dz = view.fz * Math.cos(a) + view.fx * Math.sin(a)
    const n = Math.hypot(dx, dz) || 1
    return [view.x + (dx / n) * length, view.z + (dz / n) * length]
  }
  return [[view.x, view.z], edge(-1), edge(1)]
}

export function roomConePath(view: CameraView, length: number) {
  const [apex, left, right] = roomConePoints(view, length)
  const n = (v: number) => v.toFixed(2)
  return `M${n(apex[0])},${n(apex[1])} L${n(left[0])},${n(left[1])} L${n(right[0])},${n(right[1])} Z`
}

export function sameAnchors(a: Record<string, FloorPoint>, b: Record<string, FloorPoint>) {
  const keys = Object.keys(a)
  if (keys.length !== Object.keys(b).length) return false
  return keys.every((id) => {
    const point = b[id]
    return point != null && Math.abs(point.x - a[id].x) < 1e-3 && Math.abs(point.z - a[id].z) < 1e-3
  })
}

/** Skip a camera sample that would not move the dot or open the cone. */
export function cameraMoved(a: CameraView, b: CameraView) {
  if (Math.hypot(a.x - b.x, a.z - b.z) > 0.02) return true
  const dot = a.fx * b.fx + a.fz * b.fz
  if (dot < Math.cos((2 * Math.PI) / 180)) return true
  return Math.abs(a.hfov - b.hfov) > 0.02
}
