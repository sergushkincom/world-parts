"use client"

import * as React from "react"
import { COPY, DOORS, PLAN_CALIBRATION, ROOMS, STORAGE_KEYS, VIEWPOINTS, hasScene, isScanned, roomStatus, worldOf, type RoomId, type WorldObject } from "@/lib/data"
import { equipmentFor, getRoom } from "@/lib/parts"
import {
  clampSectionMetres,
  closedSection,
  sectionOpensFor,
  sectionSpan,
  sectionTravel,
  type SectionCutState,
} from "@/lib/section"
import type { LocomotionMode } from "@/lib/walk"
import { planMapper } from "@/lib/minimap"
import { readJSON, writeJSON } from "@/lib/storage"
import { isSplatQuality, pixelRatioFor, type SplatQuality } from "@/lib/splat-quality"
import { formatRoute, navigate } from "@/hooks/use-hash-route"
import { copyText } from "@/lib/clipboard"
import { formatCamera, formatCut, parseCamera, parseCut } from "@/lib/view-link"
import {
  downloadPng,
  drawSnapshotCaption,
  pngBlobFromCanvas,
  selectedSnapshotId,
  snapshotFilename,
  snapshotObjectCaption,
} from "@/lib/snapshot"
import { ShortcutLearningProvider, useShortcutLearning } from "@/hooks/use-shortcut-learning"
import { useWorldShortcuts } from "@/hooks/use-world-shortcuts"
import { DRAWABLE, useWorld } from "@/components/world/world-provider"
import { ObjectCard } from "@/components/world/object-card"
import { RoomChrome } from "@/components/world/room-chrome"
import type { MinimapHandle } from "@/components/world/room-minimap"
import type { RoomMapHandle } from "@/components/world/room-object-map"
import { sameAnchors, type FloorPoint } from "@/lib/room-map"
import { Scene } from "@/components/world/scene"
import { SegmentationPanel } from "@/components/world/segmentation-panel"
import { SplatView, type SplatViewHandle } from "@/components/world/splat-view"

type ViewMode = "still" | "live"

type RoomRoute = {
  room: RoomId
  object: string | null
  part?: string | null
  q: string
  cam?: string | null
  move?: LocomotionMode | null
  cut?: string | null
}

const CUT_OFF: SectionCutState = { axis: "z", metres: 0 }

/** A pasted cut, clamped to this room so the slider and the plane agree. */
function cutInRoom(room: RoomId, cut: SectionCutState): SectionCutState {
  const span = sectionSpan(
    PLAN_CALIBRATION[room]?.world ?? [[-4, -12], [4, 0]],
    worldOf(room).home.position[1],
  )
  return { axis: cut.axis, metres: clampSectionMetres(cut.metres, sectionTravel(span, cut.axis)) }
}

/** The object's name in the URL: its concept when that is unique in the room ("pump"), else its id ("obj-cnc-03"). */
export function objectKey(o: WorldObject, roomObjects: WorldObject[]) {
  return roomObjects.filter((x) => x.concept === o.concept).length > 1 ? o.id : o.concept
}

/** Keeps `?room=…&object=…` and the open card in step, in both directions. */
function useObjectInHash(route: RoomRoute) {
  const { state, select, frame, openCard, setDraft } = useWorld()
  const routeRef = React.useRef(route)
  routeRef.current = route
  const appliedRef = React.useRef<string | null>(null)
  const lastCardRef = React.useRef<string | null | undefined>(undefined)

  React.useEffect(() => {
    if (!route.object) {
      appliedRef.current = null
      return
    }
    if (!state.hydrated || appliedRef.current === route.object) return
    if (state.roomId !== route.room) return
    const object = state.objects.find((o) => o.id === route.object || o.concept === route.object)
    if (!object) return
    appliedRef.current = route.object
    if (state.cardId === object.id) return
    select(object.id, "only")
    if (DRAWABLE.includes(object.status)) frame(object.id)
    openCard(object.id, "part")
    if (route.q) setDraft(route.q)
  }, [state.hydrated, state.roomId, state.objects, state.cardId, route.room, route.object, route.q, select, frame, openCard, setDraft])

  React.useEffect(() => {
    if (!state.hydrated) return
    if (lastCardRef.current === undefined) {
      lastCardRef.current = state.cardId
      return
    }
    if (lastCardRef.current === state.cardId) return
    lastCardRef.current = state.cardId
    const open = state.objects.find((o) => o.id === state.cardId)
    const key = open ? objectKey(open, state.objects) : null
    appliedRef.current = key
    const { room, q, object, part, cam, move, cut } = routeRef.current
    // The copied camera belongs to this object. A different card is a different view.
    // Walk or Orbit, and the cut, stay: they describe the view, not the card.
    const sameObject =
      open != null && object != null && (open.id === object || open.concept === object || key === object)
    navigate(
      {
        level: "room",
        room,
        object: key,
        part: key === object ? part : null,
        q,
        cam: sameObject ? cam : null,
        move: move ?? null,
        cut: cut ?? null,
      },
      { replace: true },
    )
  }, [state.hydrated, state.cardId, state.objects])
}

function useStoredFlag(key: string) {
  const [seen, setSeen] = React.useState(true)
  React.useEffect(() => {
    setSeen(readJSON(key, (value): value is boolean => value === true).value === true)
  }, [key])
  const mark = React.useCallback(() => {
    setSeen(true)
    writeJSON(key, true)
  }, [key])
  const clear = React.useCallback(() => {
    setSeen(false)
    writeJSON(key, false)
  }, [key])
  return [seen, mark, clear] as const
}

function useSplatQuality() {
  const [quality, setQuality] = React.useState<SplatQuality>("auto")
  React.useEffect(() => {
    const stored = readJSON(STORAGE_KEYS.splatQuality, isSplatQuality)
    if (stored.value) setQuality(stored.value)
  }, [])
  const update = React.useCallback((next: SplatQuality) => {
    setQuality(next)
    writeJSON(STORAGE_KEYS.splatQuality, next)
  }, [])
  return [quality, update] as const
}

/** The way out of a room, and in the corridor the doors: buttons, since a room's own door is behind its camera. */
function DoorButtons({ room, live }: { room: RoomId; live: boolean }) {
  const doors = (DOORS[room] ?? []).filter((d) => live || !d.polygon)
  if (!doors.length) return null
  return (
    <nav
      aria-label="Doors"
      className="absolute right-3 above-pill z-20 flex max-w-[60%] flex-wrap justify-end gap-1.5"
    >
      {doors.map((d) => {
        const open = hasScene(d.to)
        const status = roomStatus(getRoom(d.to))
        return (
          <button
            key={d.to}
            type="button"
            disabled={!open}
            title={open ? undefined : "Not scanned yet"}
            onClick={() => navigate({ level: "room", room: d.to, object: null, q: "" })}
            className="rounded-full bg-black/75 px-3 py-1.5 text-label font-medium text-scene-ink shadow-lg backdrop-blur-sm hover:bg-black/90 disabled:opacity-50"
          >
            {open ? `→ ${d.label}` : `${d.label} · ${status}`}
          </button>
        )
      })}
    </nav>
  )
}

export function RoomView({ route }: { route: RoomRoute }) {
  return (
    <ShortcutLearningProvider>
      <RoomViewBody route={route} />
    </ShortcutLearningProvider>
  )
}

function RoomViewBody({ route }: { route: RoomRoute }) {
  const { setRoom, state, frame, closeCard, clearSelection } = useWorld()
  // Before anything reads `state.objects`: they are this room's objects only.
  React.useLayoutEffect(() => {
    setRoom(route.room)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- setRoom is a new function each render; the room is the key
  }, [route.room])
  const exitFocusRef = React.useRef<() => boolean>(() => false)
  useWorldShortcuts({
    onEscapeRoot: () => navigate({ level: "plant", q: route.q }),
    exitFocus: () => exitFocusRef.current(),
  })
  const { noteKey } = useShortcutLearning()
  useObjectInHash(route)
  const sharedPose = React.useMemo(() => parseCamera(route.cam), [route.cam])
  const linkMove = route.move ?? null
  const linkCut = route.cut ?? null
  const cutOn = (parseCut(linkCut)?.metres ?? 0) > 0
  // A pasted view opens in Live 3D. An older link has only the camera, so it still does.
  const canLive = isScanned(route.room)
  const openLive = canLive && (sharedPose != null || linkMove === "walk" || cutOn)
  const liveKey = openLive ? `${route.cam ?? ""}|${linkMove ?? ""}|${linkCut ?? ""}` : ""
  const [mode, setMode] = React.useState<ViewMode>(openLive ? "live" : "still")
  const [seenLiveKey, setSeenLiveKey] = React.useState(liveKey)
  if (liveKey !== seenLiveKey) {
    setSeenLiveKey(liveKey)
    if (liveKey) setMode("live")
  }
  const [locomotion, setLocomotion] = React.useState<LocomotionMode>(linkMove ?? "orbit")
  const [sectionCut, setSectionCut] = React.useState<SectionCutState>(() =>
    cutInRoom(route.room, parseCut(linkCut) ?? CUT_OFF),
  )
  // Section is closed until asked for. A link with a real cut opens it, so the plane is explained.
  // `focus` moves the keyboard into the slider when the viewer opened it, not when a link did.
  const [section, setSection] = React.useState(() => ({ open: sectionOpensFor(parseCut(linkCut)), focus: false }))
  // When the link names a mode or a cut, use it. The first render already defaults a
  // missing one to Orbit and no cut, so an older link opens as before. Later, a
  // navigation that simply omits them leaves the controls alone. A new room starts whole.
  const [linkStamp, setLinkStamp] = React.useState({ room: route.room, move: linkMove, cut: linkCut })
  if (route.room !== linkStamp.room || linkMove !== linkStamp.move || linkCut !== linkStamp.cut) {
    const roomChanged = route.room !== linkStamp.room
    setLinkStamp({ room: route.room, move: linkMove, cut: linkCut })
    if (linkMove) setLocomotion(linkMove)
    if (roomChanged) {
      setSectionCut(cutInRoom(route.room, parseCut(linkCut) ?? CUT_OFF))
      setSection({ open: sectionOpensFor(parseCut(linkCut)), focus: false })
    } else {
      const nextCut = parseCut(linkCut)
      if (nextCut) setSectionCut(cutInRoom(route.room, nextCut))
      if (sectionOpensFor(nextCut)) setSection({ open: true, focus: false })
    }
  }
  const [measuring, setMeasuring] = React.useState(false)
  const toggleSection = React.useCallback((open: boolean) => {
    setSection({ open, focus: open })
    // Closed means whole. A cut with no control on screen would look like a broken scan.
    if (!open) setSectionCut(closedSection)
  }, [])
  const splatRef = React.useRef<SplatViewHandle>(null)
  const leaveFocus = React.useCallback(() => {
    navigate(
      {
        level: "room",
        room: route.room,
        object: null,
        part: null,
        q: route.q,
        cam: null,
        move: route.move ?? null,
        cut: route.cut ?? null,
      },
      { replace: true },
    )
    closeCard()
    clearSelection()
  }, [route.room, route.q, route.move, route.cut, closeCard, clearSelection])
  exitFocusRef.current = () => {
    if (mode !== "live" || !splatRef.current?.inFocus()) return false
    leaveFocus()
    return true
  }
  const minimapRef = React.useRef<MinimapHandle>(null)
  const roomMapRef = React.useRef<RoomMapHandle>(null)
  const [anchors, setAnchors] = React.useState<Record<string, FloorPoint>>({})
  const onAnchors = React.useCallback((next: Record<string, FloorPoint>) => {
    setAnchors((prev) => (sameAnchors(prev, next) ? prev : next))
  }, [])
  const [liveReady, setLiveReady] = React.useState(false)
  const [viewpoint, setViewpoint] = React.useState<number | null>(null)
  const [visited, setVisited] = React.useState<number[]>([])
  const [orbitHintSeen, dismissOrbitHint, clearOrbitHint] = useStoredFlag(STORAGE_KEYS.orbitHintSeen)
  const [quality, setQuality] = useSplatQuality()
  const [toast, setToast] = React.useState<string | null>(null)
  const [touring, setTouring] = React.useState(false)
  const toastTimer = React.useRef(0)

  const notify = React.useCallback((message: string) => {
    setToast(message)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2200)
  }, [])

  const copyView = React.useCallback(async () => {
    const pose = splatRef.current?.getPose()
    if (!pose) {
      notify("Couldn't copy the view")
      return false
    }
    const id = state.cardId ?? state.framedId ?? (state.selection.length === 1 ? state.selection[0] : null)
    const object = id ? state.objects.find((o) => o.id === id) : undefined
    const key = object ? objectKey(object, state.objects) : null
    const same =
      object != null &&
      route.object != null &&
      (object.id === route.object || object.concept === route.object || key === route.object)
    const next = {
      level: "room" as const,
      room: route.room,
      object: key,
      part: same ? (route.part ?? null) : null,
      q: route.q,
      cam: formatCamera(pose),
      move: locomotion,
      cut: formatCut(sectionCut),
    }
    const url = `${window.location.origin}${window.location.pathname}${formatRoute(next)}`
    if (!(await copyText(url))) {
      notify("Couldn't copy link")
      return false
    }
    navigate(next, { replace: true })
    return true
  }, [
    locomotion,
    notify,
    route.object,
    route.part,
    route.q,
    route.room,
    sectionCut,
    state.cardId,
    state.framedId,
    state.objects,
    state.selection,
  ])

  const takeSnapshot = React.useCallback(async () => {
    const frame = await splatRef.current?.captureFrame()
    if (!frame) {
      notify("Couldn't save the snapshot")
      return false
    }
    const ctx = frame.getContext("2d")
    if (!ctx) {
      notify("Couldn't save the snapshot")
      return false
    }
    const id = selectedSnapshotId(state.cardId, state.framedId, state.selection)
    const object = id ? state.objects.find((o) => o.id === id) : undefined
    const caption = snapshotObjectCaption(object?.name, equipmentFor(object)?.assetId)
    drawSnapshotCaption(ctx, frame.width, frame.height, caption)
    const blob = await pngBlobFromCanvas(frame)
    if (!blob) {
      notify("Couldn't save the snapshot")
      return false
    }
    downloadPng(blob, snapshotFilename(route.room, caption))
    splatRef.current?.flash()
    return true
  }, [notify, route.room, state.cardId, state.framedId, state.objects, state.selection])

  React.useEffect(() => {
    if (mode !== "still") return
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement
      if (target.closest?.("input, textarea, select, [contenteditable='true'], [role='menu'], [role='dialog']")) return
      if (document.querySelector("[role='menu'], [role='alertdialog'], [role='dialog']")) return
      if (e.key !== "r" && e.key !== "R") return
      e.preventDefault()
      frame(null)
      noteKey("reset")
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [mode, frame, noteKey])

  // A new room starts a new walk. The tape is this room's scan, so it goes too.
  // The section cut follows the link in render, so a copied cut is not cleared here.
  React.useEffect(() => {
    setViewpoint(null)
    setVisited([])
    setMeasuring(false)
    setAnchors({})
  }, [route.room])

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      // Esc inside the open Section bar closes it and hands focus back to its button.
      if (event.key === "Escape" && section.open && target?.closest?.("[data-section-cut]")) {
        event.preventDefault()
        event.stopImmediatePropagation()
        toggleSection(false)
        document.querySelector<HTMLElement>("[data-section-toggle]")?.focus()
        return
      }
      if (target?.closest?.("input, textarea, select, [contenteditable='true']")) return
      if (document.querySelector("[role='menu'], [role='alertdialog'], [role='dialog']")) return
      if (event.key === "c" || event.key === "C") {
        if (event.defaultPrevented || mode !== "live") return
        event.preventDefault()
        toggleSection(!section.open)
        noteKey("section")
        return
      }
      if (event.key === "m" || event.key === "M") {
        if (event.defaultPrevented || mode !== "live") return
        event.preventDefault()
        setMeasuring((on) => !on)
        noteKey("measure")
        return
      }
      if (event.key !== "Escape" || !measuring) return
      // The tape clears first. The next Esc still closes the card or leaves the room.
      event.preventDefault()
      event.stopImmediatePropagation()
      setMeasuring(false)
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [mode, measuring, noteKey, section.open, toggleSection])

  // Find takes over the camera; the walk starts again from wherever Find left it.
  React.useEffect(() => setViewpoint(null), [state.framedId, mode])

  const walkTo = (i: number) => {
    const vp = VIEWPOINTS[route.room]?.[i]
    if (!vp) return
    splatRef.current?.flyTo(vp.pose)
    setViewpoint(i)
    setVisited((v) => (v.includes(i) ? v : [...v, i]))
  }

  const map = planMapper(route.room)
  const framed = state.objects.find((o) => o.id === state.framedId)
  const target = framed ? worldOf(route.room).poses[framed.id]?.target : undefined
  const roomName = ROOMS.find((r) => r.id === route.room)?.name ?? "room"
  const find = framed && target && map ? { name: framed.name, at: map.inRoom(target[0], target[2]) } : null

  return (
    <div
      className="flex h-full flex-col panel:flex-row"
      style={{ "--section-chrome": mode === "live" && section.open ? "5.75rem" : "0px" } as React.CSSProperties}
    >
      <main className="relative min-h-0 flex-1">
        <h1 className="sr-only">{`world-parts — ${roomName.toLowerCase()}, segmented scene`}</h1>
        <RoomChrome
          roomId={route.room}
          q={route.q}
          mode={mode}
          onMode={(next) => {
            if (next === "live" && !canLive) return
            setMode(next)
            if (next !== "live") setMeasuring(false)
          }}
          liveDisabledReason={canLive ? null : COPY.liveGenerated}
          locomotion={locomotion}
          onLocomotion={setLocomotion}
          walkDisabledReason={!canLive ? COPY.liveGenerated : mode !== "live" ? "Switch to Live 3D to walk" : null}
          measuring={measuring}
          onMeasuring={setMeasuring}
          measureDisabledReason={!canLive ? COPY.liveGenerated : mode !== "live" ? "Switch to Live 3D to measure" : null}
          onReset={() => (mode === "live" ? splatRef.current?.reset() : frame(null))}
          quality={quality}
          onQuality={setQuality}
          showOrbitHint={mode === "live" && liveReady && !orbitHintSeen}
          minimapRef={minimapRef}
          roomMapRef={roomMapRef}
          anchors={anchors}
          live={mode === "live" && liveReady}
          viewpoint={viewpoint}
          visited={visited}
          onViewpoint={walkTo}
          find={find}
          onNotify={notify}
          copyDisabledReason={
            !canLive ? COPY.liveGenerated : mode !== "live" ? "Switch to Live 3D to copy this view" : !liveReady ? "The 3D world is still loading" : null
          }
          onCopyView={copyView}
          snapshotDisabledReason={
            !canLive
              ? COPY.liveGenerated
              : mode !== "live"
                ? "Switch to Live 3D to save this view"
                : !liveReady
                  ? "The 3D world is still loading"
                  : null
          }
          onSnapshot={takeSnapshot}
          hintBlocked={toast !== null}
          onResetOrbit={clearOrbitHint}
          showTourHint={mode === "live" && touring}
          sectionCut={sectionCut}
          sectionSpan={sectionSpan(
            PLAN_CALIBRATION[route.room]?.world ?? [[-4, -12], [4, 0]],
            worldOf(route.room).home.position[1],
          )}
          onSectionCut={setSectionCut}
          sectionOpen={section.open}
          sectionFocus={section.focus}
          onSectionOpen={toggleSection}
        />
        {mode === "live" && canLive ? (
          <SplatView
            key={route.room}
            ref={splatRef}
            attract
            pixelRatio={pixelRatioFor(quality)}
            onFallback={() => {
              setMode("still")
              setMeasuring(false)
            }}
            onCamera={(view) => {
              minimapRef.current?.setCamera(view)
              roomMapRef.current?.setCamera(view)
            }}
            onAnchors={onAnchors}
            onReadyChange={setLiveReady}
            onFirstDrag={dismissOrbitHint}
            onAttractChange={setTouring}
            locomotion={mode === "live" ? locomotion : "orbit"}
            measuring={mode === "live" && measuring}
            sectionCut={sectionCut}
            partNo={route.part ?? null}
            sharedPose={sharedPose}
            focusDamping={sharedPose ? 0.9924 : undefined}
            focusMode
            onLeaveFocus={leaveFocus}
          />
        ) : (
          <Scene />
        )}
        <DoorButtons room={route.room} live={mode === "live"} />
        <ObjectCard part={route.part ?? null} q={route.q} room={route.room} onNotify={notify} />
        {toast && (
          <p
            role="status"
            className="pointer-events-none absolute above-pill-note left-1/2 z-50 -translate-x-1/2 rounded-full bg-black/85 px-3 py-1.5 text-sm text-scene-ink shadow-lg"
          >
            {toast}
          </p>
        )}
      </main>
      <SegmentationPanel />
    </div>
  )
}
