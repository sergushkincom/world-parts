"use client"

import * as React from "react"
import { SearchIcon } from "lucide-react"
import { ROOMS, type RoomId } from "@/lib/data"
import { cn } from "@/lib/utils"
import { useShortcutLearning } from "@/hooks/use-shortcut-learning"
import { RoomMinimap, type MinimapHandle } from "@/components/world/room-minimap"
import { RoomObjectMap, type RoomMapHandle } from "@/components/world/room-object-map"
import type { FloorPoint } from "@/lib/room-map"
import { RoomBreadcrumb } from "@/components/world/room-nav"
import { RoomSearch } from "@/components/world/room-search"
import { HintSlot, ShortcutHint } from "@/components/world/shortcut-hint"
import { ShortcutsPanel } from "@/components/world/shortcuts-panel"
import { SectionCut } from "@/components/world/section-cut"
import type { SectionCutState, SectionSpan } from "@/lib/section"
import { ViewPill } from "@/components/world/view-pill"
import type { SplatQuality } from "@/lib/splat-quality"
import type { LocomotionMode } from "@/lib/walk"
import type { Point } from "@/lib/data"
import { TOUR_HINT } from "@/lib/tour"

type ViewMode = "still" | "live"

export function RoomChrome({
  roomId,
  q,
  mode,
  onMode,
  liveDisabledReason,
  locomotion,
  onLocomotion,
  walkDisabledReason,
  measuring,
  onMeasuring,
  measureDisabledReason,
  onReset,
  quality,
  onQuality,
  showOrbitHint,
  minimapRef,
  roomMapRef,
  anchors,
  live,
  viewpoint,
  visited,
  onViewpoint,
  find,
  onNotify,
  copyDisabledReason,
  onCopyView,
  snapshotDisabledReason,
  onSnapshot,
  hintBlocked,
  onResetOrbit,
  showTourHint,
  sectionCut,
  sectionSpan,
  onSectionCut,
  sectionOpen,
  sectionFocus,
  onSectionOpen,
}: {
  roomId: RoomId
  q: string
  mode: ViewMode
  onMode: (mode: ViewMode) => void
  /** Why Live 3D is greyed out, or null when this room has a splat. */
  liveDisabledReason: string | null
  locomotion: LocomotionMode
  onLocomotion: (locomotion: LocomotionMode) => void
  /** Why Walk is greyed out, or null when the live world can be walked. */
  walkDisabledReason: string | null
  measuring: boolean
  onMeasuring: (measuring: boolean) => void
  /** Why Measure is greyed out, or null when Live 3D can take two points. */
  measureDisabledReason: string | null
  onReset: () => void
  quality: SplatQuality
  onQuality: (quality: SplatQuality) => void
  showOrbitHint: boolean
  minimapRef: React.RefObject<MinimapHandle | null>
  roomMapRef: React.RefObject<RoomMapHandle | null>
  /** Splat centres, once Live 3D has lifted them. Empty on the still frame. */
  anchors: Record<string, FloorPoint>
  live: boolean
  viewpoint: number | null
  visited: number[]
  onViewpoint: (index: number) => void
  find: { name: string; at: Point } | null
  onNotify: (message: string) => void
  /** Why Copy view is greyed out, or null when Live 3D can share the camera. */
  copyDisabledReason: string | null
  /** Copies a link to the camera and the selected object. Resolves false when the copy fails. */
  onCopyView: () => Promise<boolean>
  /** Why Snapshot is greyed out, or null when Live 3D can save the scan. */
  snapshotDisabledReason: string | null
  /** Saves the current camera as a PNG. Resolves false when the canvas cannot be read. */
  onSnapshot: () => Promise<boolean>
  /** Link-copied toast is using the chip slot. */
  hintBlocked: boolean
  onResetOrbit: () => void
  /** Idle tour is running. Its line replaces the orbit hint until the viewer takes the camera. */
  showTourHint: boolean
  /** Axis and metres of the live section plane. 0 metres is off. */
  sectionCut: SectionCutState
  /** How far the plane can travel in this room. */
  sectionSpan: SectionSpan
  onSectionCut: (cut: SectionCutState) => void
  /** The Section bar is showing. Closed by default, so Live 3D opens unchanged. */
  sectionOpen: boolean
  /** Move the keyboard into the slider as the bar opens. */
  sectionFocus: boolean
  onSectionOpen: (open: boolean) => void
}) {
  const sectionId = React.useId()
  const roomName = ROOMS.find((r) => r.id === roomId)?.name ?? "Room"
  const [searchOpen, setSearchOpen] = React.useState(false)
  const [shortcutsOpen, setShortcutsOpen] = React.useState(false)
  const { touch, tipsOff, hint, setGate } = useShortcutLearning()
  const orbitVisible = showOrbitHint && !showTourHint && !measuring && !touch && !tipsOff

  React.useEffect(() => {
    setGate({ paused: orbitVisible || showTourHint || shortcutsOpen || hintBlocked, coachGestures: live })
  }, [orbitVisible, showTourHint, shortcutsOpen, hintBlocked, live, setGate])

  return (
    <>
      <div
        data-room-toolbar
        className="pointer-events-none absolute inset-x-0 top-0 z-30 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]"
      >
        <div className="panel:grid panel:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] panel:items-start panel:gap-3">
          <div
            className={cn(
              "pointer-events-auto flex items-center gap-1 rounded-full bg-black/75 p-1 text-scene-ink shadow-lg backdrop-blur-sm",
              "panel:contents panel:bg-transparent panel:p-0 panel:shadow-none",
            )}
          >
            <RoomBreadcrumb q={q} roomName={roomName} />
            {!searchOpen && (
              <span className="min-w-0 flex-1 truncate px-1 text-sm font-medium panel:hidden">{roomName}</span>
            )}
            <RoomSearch
              collapsible={searchOpen}
              onActivate={() => setSearchOpen(true)}
              onCollapse={() => setSearchOpen(false)}
              className={cn(
                "panel:w-[min(28rem,36vw)] panel:justify-self-center",
                searchOpen
                  ? "max-panel:min-w-0 max-panel:flex-1 max-panel:overflow-visible"
                  : "max-panel:pointer-events-none! max-panel:absolute! max-panel:m-[-1px]! max-panel:size-px! max-panel:overflow-hidden! max-panel:p-0!",
              )}
            />
            <span aria-hidden className="pointer-events-none hidden panel:block" />
            {!searchOpen && (
              <button
                type="button"
                aria-label="Find a part"
                onClick={() => {
                  setSearchOpen(true)
                  requestAnimationFrame(() => document.getElementById("room-find")?.focus())
                }}
                className="grid size-11 shrink-0 place-items-center rounded-full text-scene-ink hover:bg-white/10 panel:hidden"
              >
                <SearchIcon aria-hidden className="size-5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Full-size layer so the card can be dragged in the room view. It starts under the breadcrumb. */}
      <div className="pointer-events-none absolute inset-0 z-20">
        <RoomMinimap
          ref={minimapRef}
          roomId={roomId}
          live={live}
          viewpoint={viewpoint}
          visited={visited}
          onViewpoint={onViewpoint}
          find={find}
        />
        <RoomObjectMap
          ref={roomMapRef}
          roomId={roomId}
          live={live}
          anchors={anchors}
          walking={mode === "live" && locomotion === "walk"}
        />
      </div>

      <HintSlot active={orbitVisible || showTourHint || hint != null}>
        {showTourHint && (
          <p
            role="status"
            data-tour-hint
            className="max-w-[calc(100vw-6rem)] rounded-full bg-black/75 px-3 py-1.5 text-center text-label text-scene-ink shadow-lg backdrop-blur-sm"
          >
            {TOUR_HINT}
          </p>
        )}
        {orbitVisible && (
          <p className="max-w-[calc(100vw-6rem)] rounded-full bg-black/75 px-3 py-1.5 text-center text-label text-scene-ink shadow-lg backdrop-blur-sm">
            {locomotion === "walk"
              ? "Drag to look · WASD to walk · ? all shortcuts"
              : "Drag to orbit · scroll to zoom · ? all shortcuts"}
          </p>
        )}
        <ShortcutHint />
      </HintSlot>

      {mode === "live" && sectionOpen && (
        <SectionCut
          id={sectionId}
          cut={sectionCut}
          span={sectionSpan}
          focusOnOpen={sectionFocus}
          onChange={onSectionCut}
        />
      )}
      <ViewPill
        mode={mode}
        onMode={onMode}
        liveDisabledReason={liveDisabledReason}
        locomotion={locomotion}
        onLocomotion={onLocomotion}
        walkDisabledReason={walkDisabledReason}
        measuring={measuring}
        onMeasuring={onMeasuring}
        measureDisabledReason={measureDisabledReason}
        sectionOpen={mode === "live" && sectionOpen}
        onSectionOpen={onSectionOpen}
        sectionControls={sectionId}
        sectionDisabledReason={liveDisabledReason ?? (mode !== "live" ? "Switch to Live 3D to cut the scan" : null)}
        onReset={onReset}
        quality={quality}
        onQuality={onQuality}
        onNotify={onNotify}
        copyDisabledReason={copyDisabledReason}
        onCopyView={onCopyView}
        snapshotDisabledReason={snapshotDisabledReason}
        onSnapshot={onSnapshot}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />
      <ShortcutsPanel open={shortcutsOpen} onOpenChange={setShortcutsOpen} onResetOrbit={onResetOrbit} />
    </>
  )
}
