import { createJob, projectJob, scannableRooms, stopJob, type SweepJob } from "@/lib/batch-scan"
import type { RoomId, ServerTier } from "@/lib/data"

/**
 * The running scan lives outside React state so a progress tick does not
 * re-render the room. Only the card, the plan button and the clock subscribe.
 */

type Listener = () => void

let job: SweepJob | null = null
const listeners = new Set<Listener>()

function emit(next: SweepJob | null) {
  job = next
  for (const listener of listeners) listener()
}

export function getSweep(): SweepJob | null {
  return job
}

export function subscribeSweep(listener: Listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function beginSweep(
  roomIds: readonly RoomId[],
  tier: Pick<ServerTier, "label" | "secondsPerCall">,
  msPerRoom: number,
  now = Date.now(),
): SweepJob | null {
  if (job?.phase === "running") return job
  const ids = scannableRooms(roomIds)
  if (!ids.length || !(msPerRoom > 0)) return null
  const next = projectJob(createJob(ids, tier, now, msPerRoom), now)
  emit(next)
  return next
}

export function tickSweep(now = Date.now()) {
  if (!job || job.phase !== "running") return
  emit(projectJob(job, now))
}

export function haltSweep(now = Date.now(), because: string | null = null) {
  if (!job || job.phase !== "running") return
  emit(stopJob(job, now, because))
}

export function dismissSweep() {
  if (job) emit(null)
}
