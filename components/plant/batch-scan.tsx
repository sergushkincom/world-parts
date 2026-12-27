"use client"

import * as React from "react"
import { ScanIcon, XIcon } from "lucide-react"
import {
  PREVIEW_MS_PER_ROOM,
  countPhrase,
  estimateHeadline,
  foundInRoom,
  formatRoughTime,
  roomStatusPhrase,
  scannableRooms,
  sweepEstimate,
  type SweepJob,
  type SweepRoom,
} from "@/lib/batch-scan"
import { ROOMS, SERVER_TIERS, TIMING, type RoomId } from "@/lib/data"
import { getEquipment, getPart, locationRoom } from "@/lib/parts"
import { beginSweep, dismissSweep, haltSweep } from "@/lib/sweep-store"
import { useSweep } from "@/hooks/use-sweep"
import { cn } from "@/lib/utils"
import { useWorld } from "@/components/world/world-provider"
import { equipmentRoute, locationRoute, RouteLink } from "@/components/parts/route-link"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Spinner } from "@/components/ui/spinner"

function foundRoute(partNo: string, roomId: RoomId) {
  const part = getPart(partNo)
  if (!part) return null
  const stored = part.storedIn.find((location) => locationRoom(location) === roomId)
  if (stored) return locationRoute(part, stored)
  const assetId = part.installedIn.find((id) => getEquipment(id)?.room === roomId)
  const equipment = assetId ? getEquipment(assetId) : undefined
  return equipment ? equipmentRoute(equipment, part) : null
}

function paceLine(views: number, secondsPerCall: number, tierLabel: string, msPerRoom: number) {
  const previewSeconds = Math.max(1, Math.round(msPerRoom / 1000))
  return `${views} views × ~${secondsPerCall} s on ${tierLabel} is ${formatRoughTime(views * secondsPerCall)} a room. This preview spends about ${countPhrase(previewSeconds, "second")} on a room.`
}

function ScanRoomRow({ room, views, phase }: { room: SweepRoom; views: number; phase: SweepJob["phase"] }) {
  const name = ROOMS.find((item) => item.id === room.id)?.name ?? room.id
  const showBar = room.status === "scanning" || room.status === "stopped"
  return (
    <li className="flex flex-col gap-1 border-t py-2 first:border-t-0">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-row font-medium">{name}</span>
        <span className="shrink-0 text-label text-muted-foreground">{roomStatusPhrase(room, views, phase)}</span>
      </div>
      {showBar && (
        <span
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(room.progress * 100)}
          aria-label={`${name} scan`}
          className="block h-1 overflow-hidden rounded-full bg-muted"
        >
          <span
            className="motion-transition block h-full origin-left bg-status-active transition-transform duration-150 ease-linear"
            style={{ transform: `scaleX(${Math.min(1, Math.max(0, room.progress))})` }}
          />
        </span>
      )}
      {room.found.length > 0 && (
        <ul aria-label={`Parts found in ${name}`} className="flex max-h-24 flex-col gap-0.5 overflow-y-auto">
          {room.found.map((part) => {
            const to = foundRoute(part.partNo, room.id)
            const label = (
              <>
                <span className="font-mono">{part.partNo}</span>
                <span className="text-muted-foreground">{` · ${part.where}`}</span>
              </>
            )
            return (
              <li key={part.partNo} className="truncate text-label">
                {to ? (
                  <RouteLink to={to} className="hover:underline">
                    {label}
                  </RouteLink>
                ) : (
                  label
                )}
              </li>
            )
          })}
        </ul>
      )}
    </li>
  )
}

function SweepRun({ job }: { job: SweepJob }) {
  const active = job.rooms.find((room) => room.status === "scanning")
  const activeName = ROOMS.find((room) => room.id === active?.id)?.name
  const kept = job.rooms.reduce((sum, room) => sum + room.found.length, 0)
  const announcement =
    job.phase === "running"
      ? `Scanning ${activeName ?? "the next room"}, ${job.rooms.findIndex((room) => room.status === "scanning") + 1} of ${job.rooms.length}.`
      : job.phase === "cancelled"
        ? `Scan stopped. ${countPhrase(kept, "part")} kept.`
        : `Scan finished. ${countPhrase(kept, "part")} kept.`

  return (
    <div className="flex flex-col gap-2">
      <p className="text-row font-medium">{estimateHeadline(job.estimate, job.tierLabel)}</p>
      <p className="text-label text-pretty text-muted-foreground">
        {paceLine(job.estimate.views, job.secondsPerCall, job.tierLabel, job.msPerRoom)} Cancel keeps whatever is already found.
      </p>
      <p role="status" className="text-label text-muted-foreground">
        {announcement}
      </p>
      {job.stoppedBecause && <p className="text-label text-status-failed">{job.stoppedBecause}</p>}
      <ul aria-label="Rooms in this scan" className="flex flex-col">
        {job.rooms.map((room) => (
          <ScanRoomRow key={room.id} room={room} views={job.estimate.views} phase={job.phase} />
        ))}
      </ul>
    </div>
  )
}

function SweepSetup() {
  const { state } = useWorld()
  const tier = SERVER_TIERS.find((item) => item.id === state.serverTier) ?? SERVER_TIERS[0]
  const [picked, setPicked] = React.useState<RoomId[]>(() => scannableRooms(ROOMS.map((room) => room.id)))
  const estimate = sweepEstimate(picked, tier.secondsPerCall)
  const ready = state.serverStatus === "online"

  const toggle = (id: RoomId, on: boolean) => {
    setPicked((current) => {
      const next = new Set(current)
      if (on) next.add(id)
      else next.delete(id)
      return scannableRooms([...next])
    })
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        if (!ready || picked.length === 0) return
        beginSweep(picked, tier, PREVIEW_MS_PER_ROOM)
      }}
    >
      <p className="text-row font-medium">
        {picked.length === 0 ? "Pick at least one room." : estimateHeadline(estimate, tier.label)}
      </p>
      <p className="text-label text-pretty text-muted-foreground">
        {picked.length === 0
          ? "The office is generated, and the loading bay has no capture, so they stay out."
          : `${paceLine(TIMING.sweepViews, tier.secondsPerCall, tier.label, PREVIEW_MS_PER_ROOM)} Cancel keeps whatever is already found.`}
      </p>
      {estimate.locations > estimate.parts && (
        <p className="text-label text-pretty text-muted-foreground">
          A part in more than one room is counted once above and listed in each room.
        </p>
      )}
      {!ready && (
        <p className="text-label text-muted-foreground">
          {state.serverStatus === "unreachable"
            ? "Server unreachable — the scan stays paused."
            : "Waiting for the segmentation server."}
        </p>
      )}
      <ul aria-label="Rooms to scan" className="flex flex-col">
        {ROOMS.map((room) => {
          const count = room.scanned ? foundInRoom(room.id).length : 0
          const checked = picked.includes(room.id)
          const fieldId = `scan-room-${room.id}`
          return (
            <li key={room.id} className="border-t py-1.5 first:border-t-0">
              <div
                className={cn(
                  "flex items-center gap-2",
                  !room.scanned && "cursor-not-allowed text-muted-foreground",
                )}
              >
                <Checkbox
                  id={fieldId}
                  checked={checked}
                  disabled={!room.scanned}
                  onCheckedChange={(value) => toggle(room.id, value === true)}
                />
                <label htmlFor={fieldId} className="flex min-w-0 flex-1 items-center gap-2 text-row">
                  <span className="min-w-0 flex-1 truncate">{room.name}</span>
                  <span className="shrink-0 text-label tabular-nums text-muted-foreground">
                    {room.scanned ? (count === 0 ? "no parts" : countPhrase(count, "part")) : room.generated ? "generated" : "needs a capture"}
                  </span>
                </label>
              </div>
            </li>
          )
        })}
      </ul>
      <div className="flex justify-end pt-1">
        <Button type="submit" size="sm" disabled={!ready || picked.length === 0}>
          <ScanIcon aria-hidden data-icon="inline-start" />
          Start scan
        </Button>
      </div>
    </form>
  )
}

/** The estimate, the per-room progress, and Cancel. Shared by the plan card and the room panel. */
export function BatchScan() {
  const job = useSweep()

  return (
    <div className="flex flex-col gap-3">
      {job ? <SweepRun job={job} /> : <SweepSetup />}
      {job && (
        <div className="flex justify-end">
          {job.phase === "running" ? (
            <Button type="button" size="sm" variant="secondary" onClick={() => haltSweep()}>
              Cancel
            </Button>
          ) : (
            <Button type="button" size="sm" variant="secondary" onClick={() => dismissSweep()}>
              New scan
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

export function scanButtonLabel(job: SweepJob | null) {
  if (!job) return "Scan rooms"
  if (job.phase === "running") {
    const active = job.rooms.find((room) => room.status === "scanning")
    const name = ROOMS.find((room) => room.id === active?.id)?.name
    return name ? `Scanning ${name}` : "Scanning rooms"
  }
  return job.phase === "cancelled" ? "Scan stopped" : "Scan finished"
}

export function ScanRoomsButton({ onOpen }: { onOpen: () => void }) {
  const job = useSweep()
  const running = job?.phase === "running"
  return (
    <Button type="button" size="sm" variant="secondary" onClick={onOpen}>
      {running ? <Spinner aria-hidden data-icon="inline-start" /> : <ScanIcon aria-hidden data-icon="inline-start" />}
      {scanButtonLabel(job)}
    </Button>
  )
}

/** Tells the plan which room is being scanned, and only when that room changes. */
export function ScanRoomSync({ onRoom }: { onRoom: (id: RoomId | null) => void }) {
  const job = useSweep()
  const active = job?.phase === "running" ? (job.rooms.find((room) => room.status === "scanning")?.id ?? null) : null
  const onRoomRef = React.useRef(onRoom)
  onRoomRef.current = onRoom

  React.useEffect(() => {
    onRoomRef.current(active)
  }, [active])

  return null
}

export function ScanRoomsCard({ onHide }: { onHide: () => void }) {
  const cardRef = React.useRef<HTMLElement>(null)

  React.useEffect(() => {
    cardRef.current?.focus()
  }, [])

  return (
    <section
      ref={cardRef}
      tabIndex={-1}
      aria-label="Scan rooms"
      className="flex max-h-[min(32rem,calc(100dvh-8rem))] w-[min(26rem,calc(100vw-2rem))] flex-col rounded-lg border bg-popover text-popover-foreground shadow-xl outline-none"
    >
      <div className="flex items-start justify-between gap-2 px-3 pt-3">
        <h2 className="text-row font-semibold">Scan rooms</h2>
        <Button type="button" variant="ghost" size="icon-xs" aria-label="Hide scan" onClick={onHide}>
          <XIcon aria-hidden />
        </Button>
      </div>
      <div className="min-h-0 overflow-y-auto px-3 pt-2 pb-3">
        <BatchScan />
      </div>
    </section>
  )
}
