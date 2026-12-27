"use client"

import * as React from "react"
import { PLAN, type Room, type RoomId } from "@/lib/data"
import { getRoom, inventoryHits, isSearchable, searchPlant, type SearchOption } from "@/lib/search"
import { navigate } from "@/hooks/use-hash-route"
import { DRAWABLE, roomOf, useWorld } from "@/components/world/world-provider"
import { ScanRoomSync, ScanRoomsButton, ScanRoomsCard } from "@/components/plant/batch-scan"
import { FloorPlan } from "@/components/plant/floor-plan"
import { BOX } from "@/components/plant/plan-viewport"
import { PlantSearch } from "@/components/plant/plant-search"
import { RoomNote } from "@/components/plant/room-note"
import { ViewSwitch } from "@/components/parts/view-switch"

const SKIP_SLASH_INSIDE = "input, textarea, select, [contenteditable='true']"

export function PlantView({ q, pin = null }: { q: string; pin?: RoomId | null }) {
  // A pinned room arrives from a list location link: open its note straight away.
  const [noteRoom, setNoteRoom] = React.useState<RoomId | null>(pin)
  const [scanOpen, setScanOpen] = React.useState(false)
  const [scanRoom, setScanRoom] = React.useState<RoomId | null>(null)
  const noteRef = React.useRef(noteRoom)
  noteRef.current = noteRoom
  const scanOpenRef = React.useRef(scanOpen)
  scanOpenRef.current = scanOpen
  const inputRef = React.useRef<HTMLInputElement>(null)
  const reportScanRoom = React.useCallback((id: RoomId | null) => {
    setScanRoom((current) => (current === id ? current : id))
  }, [])
  const { allObjects } = useWorld()
  const worldObjects = React.useMemo(() => allObjects.filter((o) => DRAWABLE.includes(o.status)), [allObjects])
  const { groups, options } = React.useMemo(() => searchPlant(q, worldObjects), [q, worldObjects])
  const hitRooms = React.useMemo(
    () => (isSearchable(q) ? new Set(groups.map((g) => g.room.id)) : null),
    [q, groups],
  )

  const noteHits = React.useMemo(
    () => inventoryHits(groups.find((g) => g.room.id === noteRoom)),
    [groups, noteRoom],
  )

  const setQuery = (next: string) => navigate({ level: "plant", q: next }, { replace: true })

  const openOption = ({ hit, room }: SearchOption) => {
    setScanOpen(false)
    if (hit.kind === "inventory") {
      setNoteRoom(room.id)
      return
    }
    const part = hit.kind === "equipment" ? null : hit.part.partNo
    navigate({ level: "room", room: roomOf(hit.object), object: hit.object.id, part, q })
  }

  const openScan = () => {
    setNoteRoom(null)
    setScanOpen(true)
  }

  const openRoom = (room: Room) => {
    setScanOpen(false)
    if (room.scanned || room.generated) {
      const match = options.find((o) => o.room.id === room.id && o.hit.kind !== "inventory")
      if (match) openOption(match)
      else navigate({ level: "room", room: room.id, object: null, q: "" })
    }
    else setNoteRoom((current) => (current === room.id ? null : room.id))
  }

  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      const inField = (e.target as HTMLElement).closest?.(SKIP_SLASH_INSIDE)
      if (e.key === "/" && !inField) {
        e.preventDefault()
        inputRef.current?.focus()
        inputRef.current?.select()
      } else if (e.key === "Escape" && !inField) {
        // One level at a time: close the note, then back to the list.
        if (scanOpenRef.current) setScanOpen(false)
        else if (noteRef.current) setNoteRoom(null)
        else navigate({ level: "parts", q: new URLSearchParams(window.location.search).get("q") ?? "" })
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  return (
    <div className="flex h-full flex-col">
      <header className="relative z-20 flex items-start gap-2 px-4 pt-5 pb-2 max-[600px]:flex-col max-[600px]:items-center max-[600px]:pt-4">
        <h1 className="sr-only">world-parts — plant overview</h1>
        <div className="flex w-full min-w-0 flex-1 flex-col items-center gap-2">
          <PlantSearch
            q={q}
            onQuery={setQuery}
            groups={groups}
            options={options}
            onOpen={openOption}
            inputRef={inputRef}
          />
          {!scanOpen && <ScanRoomsButton onOpen={openScan} />}
        </div>
        <ViewSwitch view="plant" q={q} />
      </header>

      <main className="relative min-h-0 flex-1">
        {/* From 600 px the blueprint card hugs the building: as wide as fits, height from the building's shape.
            Narrower, it fills the area and opens zoomed to the height (see PlanViewport). */}
        <div className="mx-auto flex size-full items-center justify-center px-3 pb-3 [container-type:size]" style={{ maxWidth: PLAN.maxWidth }}>
          <div
            className="size-full min-[600px]:h-auto min-[600px]:w-[min(100cqw,calc(100cqh*var(--plan-ratio)))] min-[600px]:aspect-(--plan-ratio)"
            style={{ "--plan-ratio": BOX.w / BOX.h } as React.CSSProperties}
          >
            <FloorPlan hits={hitRooms} focusRoom={noteRoom} scanRoom={scanRoom} onRoom={openRoom} />
          </div>
        </div>

        <ScanRoomSync onRoom={reportScanRoom} />
        {scanOpen && (
          <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-4">
            <div className="pointer-events-auto">
              <ScanRoomsCard onHide={() => setScanOpen(false)} />
            </div>
          </div>
        )}

        {noteRoom && !scanOpen && (
          <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center px-4">
            <div className="pointer-events-auto">
              <RoomNote room={getRoom(noteRoom)} hits={noteHits} onClose={() => setNoteRoom(null)} />
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
