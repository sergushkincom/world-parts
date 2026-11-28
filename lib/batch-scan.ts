import { PARTS, ROOMS, TIMING, type Part, type RoomId, type ServerTier } from "@/lib/data"
import { getEquipment, locationRoom, partInRoom, placeLabel } from "@/lib/parts"

/**
 * A batch scan walks the rooms that have a capture.
 * The time on the card is the real server pace (views × seconds per call).
 * The preview clock is shorter so the pass can be watched; Cancel still keeps
 * whatever that clock had already revealed.
 */

/** How long the preview spends on one room. The card still quotes the real server time. */
export const PREVIEW_MS_PER_ROOM = 2000

export type SweepRoomStatus = "waiting" | "scanning" | "done" | "stopped"

export interface FoundPart {
  partNo: string
  name: string
  /** Where it sits in this room: a bin, a shelf, or the machine it is fitted in. */
  where: string
}

export interface SweepRoom {
  id: RoomId
  status: SweepRoomStatus
  /** 0–1 through this room's views. */
  progress: number
  found: FoundPart[]
}

export interface SweepEstimate {
  rooms: number
  /** Distinct part records across the rooms. */
  parts: number
  /** Per-room listings. Higher when one part sits in more than one room. */
  locations: number
  /** Honest wait, in seconds, at the selected server's pace. */
  seconds: number
  views: number
}

export interface SweepJob {
  phase: "running" | "done" | "cancelled"
  startedAt: number
  msPerRoom: number
  roomIds: RoomId[]
  tierLabel: string
  secondsPerCall: number
  estimate: SweepEstimate
  /** Set when the server drops out mid-pass. A plain Cancel leaves this empty. */
  stoppedBecause: string | null
  rooms: SweepRoom[]
}

/** Scanned rooms only, in plan order, duplicates dropped. */
export function scannableRooms(ids: readonly RoomId[]): RoomId[] {
  const want = new Set(ids)
  return ROOMS.filter((room) => room.scanned && want.has(room.id)).map((room) => room.id)
}

function whereInRoom(part: Part, roomId: RoomId): string {
  const stored = part.storedIn.find((location) => locationRoom(location) === roomId)
  if (stored) return placeLabel(stored)
  const assetId = part.installedIn.find((id) => getEquipment(id)?.room === roomId)
  const equipment = assetId ? getEquipment(assetId) : undefined
  if (equipment) return `installed in ${equipment.name.toLowerCase()} ${equipment.assetId}`
  return "in this room"
}

/** Parts this room would locate, in part-number order. */
export function foundInRoom(roomId: RoomId): FoundPart[] {
  return PARTS.filter((part) => partInRoom(part, roomId))
    .map((part) => ({ partNo: part.partNo, name: part.name, where: whereInRoom(part, roomId) }))
    .sort((a, b) => a.partNo.localeCompare(b.partNo))
}

export function sweepEstimate(
  roomIds: readonly RoomId[],
  secondsPerCall: number,
  views: number = TIMING.sweepViews,
): SweepEstimate {
  const ids = scannableRooms(roomIds)
  const lists = ids.map((id) => foundInRoom(id))
  const parts = new Set(lists.flatMap((list) => list.map((part) => part.partNo)))
  return {
    rooms: ids.length,
    parts: parts.size,
    locations: lists.reduce((sum, list) => sum + list.length, 0),
    seconds: ids.length * views * Math.max(0, secondsPerCall),
    views,
  }
}

export function countPhrase(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`
}

/** Rough, on purpose: the card is an estimate, not a quote. */
export function formatRoughTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 1) return "under a second"
  if (seconds < 50) return `about ${Math.round(seconds)} s`
  if (seconds < 90) return "about a minute"
  const minutes = seconds / 60
  if (minutes < 10) {
    const rounded = Math.round(minutes * 2) / 2
    if (rounded <= 1) return "about a minute"
    const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
    return `about ${text} min`
  }
  return `about ${Math.round(minutes)} min`
}

export function estimateHeadline(estimate: SweepEstimate, tierLabel: string): string {
  return `${countPhrase(estimate.rooms, "room")} · ${countPhrase(estimate.parts, "part")} · ${formatRoughTime(estimate.seconds)} on ${tierLabel}`
}

/** How many parts a room has revealed at this fraction of its views. */
export function revealedCount(total: number, progress: number): number {
  if (total <= 0 || progress <= 0) return 0
  if (progress >= 1) return total
  return Math.min(total, Math.ceil(progress * total))
}

/** 1-based view inside a room. Progress 0 is still the first view. */
export function viewAt(progress: number, views: number): number {
  if (views <= 1) return 1
  const clamped = Math.min(1, Math.max(0, progress))
  return Math.min(views, Math.max(1, Math.ceil(clamped * views)))
}

export function roomStatusPhrase(room: SweepRoom, views: number, phase: SweepJob["phase"]): string {
  const count = room.found.length
  if (room.status === "done") return count ? `Done · ${countPhrase(count, "part")}` : "Done · no parts"
  if (room.status === "stopped") {
    const view = `view ${viewAt(room.progress, views)} of ${views}`
    return count ? `Stopped · ${view} · ${countPhrase(count, "part")} kept` : `Stopped · ${view} · nothing found yet`
  }
  if (room.status === "scanning") return `Scanning · view ${viewAt(room.progress, views)} of ${views}`
  return phase === "running" ? "Waiting" : "Not started"
}

export function createJob(
  roomIds: readonly RoomId[],
  tier: Pick<ServerTier, "label" | "secondsPerCall">,
  startedAt: number,
  msPerRoom: number,
): SweepJob {
  const ids = scannableRooms(roomIds)
  return {
    phase: "running",
    startedAt,
    msPerRoom,
    roomIds: ids,
    tierLabel: tier.label,
    secondsPerCall: tier.secondsPerCall,
    estimate: sweepEstimate(ids, tier.secondsPerCall),
    stoppedBecause: null,
    rooms: ids.map((id) => ({ id, status: "waiting", progress: 0, found: [] })),
  }
}

/** Where the pass is at `now`. A job that is no longer running stays as it was. */
export function projectJob(job: SweepJob, now: number): SweepJob {
  if (job.phase !== "running") return job
  const span = job.msPerRoom
  if (!(span > 0) || job.roomIds.length === 0) {
    return {
      ...job,
      phase: "done",
      rooms: job.roomIds.map((id) => ({ id, status: "done", progress: 1, found: foundInRoom(id) })),
    }
  }
  const elapsed = Math.max(0, now - job.startedAt)
  const rooms: SweepRoom[] = job.roomIds.map((id, index) => {
    const start = index * span
    const all = foundInRoom(id)
    if (elapsed >= start + span) return { id, status: "done", progress: 1, found: all }
    if (elapsed >= start) {
      const progress = (elapsed - start) / span
      return { id, status: "scanning", progress, found: all.slice(0, revealedCount(all.length, progress)) }
    }
    return { id, status: "waiting", progress: 0, found: [] }
  })
  const phase = elapsed >= job.roomIds.length * span ? "done" : "running"
  return { ...job, phase, rooms }
}

/**
 * Stop the pass. Rooms already finished keep every part. The room in progress
 * keeps the parts revealed so far. Rooms not started stay empty.
 * Stopping after the last room has finished just records a finished pass.
 */
export function stopJob(job: SweepJob, now: number, because: string | null = null): SweepJob {
  if (job.phase !== "running") return job
  const projected = projectJob(job, now)
  if (projected.phase === "done") return projected
  return {
    ...projected,
    phase: "cancelled",
    stoppedBecause: because,
    rooms: projected.rooms.map((room) => (room.status === "scanning" ? { ...room, status: "stopped" } : room)),
  }
}
