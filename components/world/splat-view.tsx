"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import { TriangleAlertIcon } from "lucide-react"
import { OBJECT_PALETTE, PLAN_CALIBRATION, worldOf, type CameraPose, type WorldObject } from "@/lib/data"
import { beginFocus, type FocusSession } from "@/lib/focus-mode"
import { formatCamera, formatMeasure, type MeasureTape } from "@/lib/view-link"
import { tourStops } from "@/lib/tour"
import { floorY, guideSpot } from "@/lib/guide"
import { sectionSpan, type SectionCutState } from "@/lib/section"
import { roomAabb, type LocomotionMode } from "@/lib/walk"
import { drawIdMask, measureObjects, type MaskObject, type SplatStats } from "@/lib/splat-mask"
import type { CameraView } from "@/lib/minimap"
import type { Focus, SplatCanvasHandle, SplatStatus } from "@/components/world/splat-canvas"
import { Button } from "@/components/ui/button"
import { useAttractTour } from "@/hooks/use-attract-tour"
import { DRAWABLE, useWorld } from "@/components/world/world-provider"
import { SplatMarkers, type MarkersHandle } from "@/components/world/splat-markers"
import { MeasureOverlay, type MeasureOverlayHandle } from "@/components/world/measure-overlay"
import { FloorPath, type FloorPathHandle } from "@/components/world/floor-path"
import { FocusBack } from "@/components/world/focus-back"
import { LoadOutline } from "@/components/world/load-outline"
import { ViewCube, type ViewCubeHandle } from "@/components/world/view-cube"
import { facePose, type ViewCubeFace } from "@/lib/view-cube"
import { applyMeasureClick, type MeasureIssue, type MeasurePoint } from "@/lib/measure"
import { OUTLINE_REVEAL_HOLD_MS, OUTLINE_REVEAL_MS, OUTLINE_REVEAL_REDUCED_MS } from "@/lib/room-outline"
import type { SurfacePick } from "@/components/world/splat-pick"

// WebGL can't run on the server: load the engine only in the browser, and only when Live 3D is on.
const SplatCanvas = dynamic(() => import("@/components/world/splat-canvas").then((m) => m.SplatCanvas), {
  ssr: false,
})

/**
 * The card sits top-right, so turn the camera a little to the right where it stands:
 * the object lands left of centre, in the free part of the view. Turning (not sliding)
 * keeps the camera inside the room even for far objects.
 */
function besideCard(pose: CameraPose, a: number): CameraPose {
  const [px, py, pz] = pose.position
  const [tx, ty, tz] = pose.target
  const fx = tx - px
  const fz = tz - pz
  // Right of forward on the floor plane: (−fz, fx).
  const nx = fx * Math.cos(a) - fz * Math.sin(a)
  const nz = fz * Math.cos(a) + fx * Math.sin(a)
  return { position: pose.position, target: [px + nx, py + (ty - py), pz + nz] }
}

/**
 * Rooms without hand-measured poses: stand between the door and the object, 55% of the way, and look at the
 * centre of its lifted splats. The still's camera is at the origin, so the line from it to the object is clear.
 */
function poseFromAnchor(anchor: [number, number, number]): CameraPose {
  const [x, y, z] = anchor
  return { target: anchor, position: [x * 0.55, y * 0.3, z * 0.55] }
}

function focusFor(o: WorldObject, stats: SplatStats | undefined, look: Focus["look"]): Focus | null {
  if (!stats) return null
  const hex = OBJECT_PALETTE[o.colorIndex % OBJECT_PALETTE.length]
  const color = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]
  return { maskId: stats.maskId, near: stats.near, far: stats.far, color, look }
}

const subscribeNoop = () => () => {}

/**
 * `?splat=lod` / `?splat=sog`, remembered for the tab: the app's own routing rewrites the query on every
 * navigation and drops parameters it doesn't know.
 */
function readLodFlag() {
  const fromUrl = new URLSearchParams(window.location.search).get("splat")
  try {
    if (fromUrl === "lod" || fromUrl === "sog") window.sessionStorage.setItem("world-parts:splat", fromUrl)
    return (fromUrl ?? window.sessionStorage.getItem("world-parts:splat")) === "lod"
  } catch {
    return fromUrl === "lod"
  }
}

export type SplatViewHandle = {
  flyTo: (pose: CameraPose) => void
  reset: () => void
  /** Where the camera stands and where it looks, or null before the world is up. */
  getPose: () => CameraPose | null
  /** The finished tape, or null when Measure has fewer than two points. */
  getMeasure: () => MeasureTape | null
  /** True once a framed object has a camera to return to. */
  inFocus: () => boolean
}

type SplatViewProps = {
  onFallback: () => void
  /** Every frame: where the camera stands and looks on the floor. For the minimap; write to the DOM, not state. */
  onCamera?: (view: CameraView) => void
  /** Object centres, once the masks have been lifted. The room map draws these instead of a sketch. */
  onAnchors?: (anchors: Record<string, { x: number; z: number }>) => void
  onReadyChange?: (ready: boolean) => void
  /** First drag in the live world. Dismisses the one-time orbit hint. */
  onFirstDrag?: () => void
  /** Back-buffer scale. Does not reload the splat. */
  pixelRatio?: number
  /** Camera ease-out for flights; see SplatCanvas. */
  focusDamping?: number
  /** Replaces the marker's own click (select, frame, open the card). */
  onPick?: (id: string) => void
  /**
   * Idle object tour. On in the room's Live 3D, off in the split view, where a row already owns the camera.
   * The tour never opens the parts card, and it stays off while Walk owns the camera.
   */
  attract?: boolean
  /** True while the tour is visiting. The room uses it for the "watch, or drag" hint. */
  onAttractChange?: (active: boolean) => void
  /** Orbit, or walk at eye height inside the room. The view pill owns the choice. */
  locomotion?: LocomotionMode
  /** Two-point distance. Callouts and the idle tour stand down while this is on. */
  measuring?: boolean
  /** A tape from a copied link. Applied once the scan is up, so a colleague sees the same reading. */
  savedMeasure?: MeasureTape | null
  /** The part open in the room. In Walk, the floor path runs to where that part is kept. */
  partNo?: string | null
  /**
   * A view from a copied link. While it is set, the camera eases here instead of to the
   * framed object's own pose, and the idle tour stays off.
   */
  sharedPose?: CameraPose | null
  /**
   * Axis and metres of the section plane. 0 metres shows the whole scan.
   * The plane stays on that axis while the camera moves.
   */
  sectionCut?: SectionCutState
  /**
   * Live room only. Framing an object mutes the rest of the scan and remembers the camera.
   * The split view leaves this off: its rows own the camera.
   */
  focusMode?: boolean
  /** Back and Esc. The room drops the framed object and the copied camera. */
  onLeaveFocus?: () => void
}

export const SplatView = React.forwardRef<SplatViewHandle, SplatViewProps>(function SplatView(
  {
    onFallback,
    onCamera,
    onAnchors,
    onReadyChange,
    onFirstDrag,
    pixelRatio,
    focusDamping,
    onPick,
    attract = false,
    onAttractChange,
    locomotion = "orbit",
    measuring = false,
    savedMeasure = null,
    partNo = null,
    sharedPose = null,
    sectionCut,
    focusMode = false,
    onLeaveFocus,
  },
  handle,
) {
  const ref = React.useRef<SplatCanvasHandle>(null)
  const sessionRef = React.useRef<FocusSession | null>(null)
  const [focusing, setFocusing] = React.useState(false)
  const publishSession = React.useCallback((session: FocusSession | null) => {
    sessionRef.current = session
    setFocusing((on) => (on === (session != null) ? on : session != null))
  }, [])
  const markersRef = React.useRef<MarkersHandle>(null)
  const measureRef = React.useRef<MeasureOverlayHandle>(null)
  const pathRef = React.useRef<FloorPathHandle>(null)
  const cubeRef = React.useRef<ViewCubeHandle>(null)
  const [measurePoints, setMeasurePoints] = React.useState<MeasurePoint[]>(() =>
    savedMeasure ? [savedMeasure[0], savedMeasure[1]] : [],
  )
  const measurePointsRef = React.useRef(measurePoints)
  measurePointsRef.current = measurePoints
  const [measureIssue, setMeasureIssue] = React.useState<MeasureIssue>("none")
  React.useImperativeHandle(handle, () => ({
    flyTo: (pose) => ref.current?.flyTo(pose),
    reset: () => ref.current?.reset(),
    getPose: () => ref.current?.getPose() ?? null,
    getMeasure: () => {
      const points = measurePointsRef.current
      return points.length >= 2 ? [points[0], points[1]] : null
    },
    inFocus: () => sessionRef.current != null,
  }))
  const { state, hover } = useWorld()
  const hoverRef = React.useRef(hover)
  hoverRef.current = hover
  const [status, setStatus] = React.useState<SplatStatus>({ kind: "loading", progress: null })
  const [holdOutline, setHoldOutline] = React.useState(true)
  const world = worldOf(state.roomId)
  const bounds = roomAabb(PLAN_CALIBRATION[state.roomId]?.world ?? [[-4, -12], [4, 0]], world.home.position[1])
  // Spike: `?splat=lod` streams the level-of-detail version where a room has one; everything else is unchanged.
  const wantLod = React.useSyncExternalStore(subscribeNoop, readLodFlag, () => false)
  const lodWorld = wantLod ? world.splat.lod : undefined
  const worldSrc = lodWorld ? lodWorld.src : world.splat.src
  const [seenSrc, setSeenSrc] = React.useState(worldSrc)
  if (worldSrc !== seenSrc) {
    setSeenSrc(worldSrc)
    setStatus({ kind: "loading", progress: null })
  }
  // Phones get a splat budget; desktops stream the full detail.
  const coarsePointer = React.useSyncExternalStore(
    subscribeNoop,
    () => window.matchMedia("(pointer: coarse)").matches,
    () => false,
  )
  const readyRef = React.useRef(onReadyChange)
  readyRef.current = onReadyChange
  React.useEffect(() => {
    readyRef.current?.(status.kind === "ready")
    return () => readyRef.current?.(false)
  }, [status.kind])

  // The drawing stays up until the scan has finished fading over it.
  React.useEffect(() => {
    if (status.kind !== "ready") {
      setHoldOutline(true)
      return
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const ms = (reduced ? OUTLINE_REVEAL_REDUCED_MS : OUTLINE_REVEAL_MS) + OUTLINE_REVEAL_HOLD_MS
    const id = window.setTimeout(() => setHoldOutline(false), ms)
    return () => window.clearTimeout(id)
  }, [status.kind])

  // Lift the still's masks onto the world once it's loaded: which splats belong to which object.
  const maskObjects: MaskObject[] = React.useMemo(
    () =>
      state.objects
        .filter((o) => DRAWABLE.includes(o.status) && o.polygon)
        .map((o) => {
          const target = world.poses[o.id]?.target
          return { id: o.id, polygon: o.polygon!, depth: target ? -target[2] : undefined }
        }),
    [state.objects, world],
  )
  const maskKey = maskObjects.map((o) => o.id).join(",")
  const [stats, setStats] = React.useState<Map<string, SplatStats>>(new Map())
  const anchorsCb = React.useRef(onAnchors)
  anchorsCb.current = onAnchors
  React.useEffect(() => {
    const report = anchorsCb.current
    if (!report) return
    const next: Record<string, { x: number; z: number }> = {}
    for (const [id, stat] of stats) next[id] = { x: stat.anchor[0], z: stat.anchor[2] }
    report(next)
  }, [stats])
  React.useEffect(() => {
    if (status.kind !== "ready" || !maskObjects.length) return
    const mask = drawIdMask(maskObjects)
    ref.current?.setObjectMask(mask)
    const centers = ref.current?.centers()
    if (centers) {
      setStats(measureObjects(centers, mask, maskObjects))
      return
    }
    // Streamed world: no centres in the browser, so read the stats lifted once from the full .sog.
    if (!lodWorld?.stats) return
    let cancelled = false
    fetch(lodWorld.stats)
      .then((r) => (r.ok ? (r.json() as Promise<Record<string, SplatStats>>) : null))
      .then((json) => {
        if (cancelled || !json) return
        const ids = new Set(maskObjects.map((o) => o.id))
        setStats(new Map(Object.entries(json).filter(([id]) => ids.has(id))))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-measure only when the set of objects changes
  }, [status.kind, maskKey])

  // Dev only: export the lifted stats, to precompute them for the streamed version (stats.json).
  React.useEffect(() => {
    if (process.env.NODE_ENV !== "development") return
    ;(window as unknown as { __splatStats?: object }).__splatStats = Object.fromEntries(stats)
  }, [stats])

  // Find → fly: the framed object's hand-measured pose, or home when nothing is framed.
  // While the tour is running this stays out of the way, or a mask arriving would pull the camera home.
  // After the viewer stops the tour, `homeLock` does the same job: the camera stays where they left it.
  const attractRef = React.useRef(false)
  const homeLock = React.useRef(false)
  const stops = tourStops(
    state.roomId,
    state.objects
      .filter((o) => DRAWABLE.includes(o.status) && (stats.get(o.id)?.anchor ?? world.poses[o.id]?.target))
      .map((o) => o.id),
  )
  const tour = useAttractTour({
    // A shared view owns the camera. The tour would fly somewhere else.
    enabled: attract && sharedPose == null,
    // The tour waits until the scan has finished fading in, so it does not pull the camera during the reveal.
    ready: status.kind === "ready" && !holdOutline,
    framedId: state.framedId,
    cardId: state.cardId,
    walking: locomotion === "walk",
    measuring,
    stops,
    flyTo: (id) => {
      const anchor = stats.get(id)?.anchor
      const pose = world.poses[id] ?? (anchor ? poseFromAnchor(anchor) : undefined)
      if (pose) ref.current?.flyTo(pose)
    },
    goHome: () => ref.current?.reset(),
    hold: () => ref.current?.hold(),
    onUserStop: () => {
      homeLock.current = true
    },
  })
  attractRef.current = tour.phase !== "off"
  const attractChangeRef = React.useRef(onAttractChange)
  attractChangeRef.current = onAttractChange
  React.useEffect(() => {
    attractChangeRef.current?.(tour.phase !== "off")
  }, [tour.phase])
  React.useEffect(() => () => attractChangeRef.current?.(false), [])

  // Turning Measure off drops the tape. Turning it on clears a stuck hover so the tint lets go.
  React.useEffect(() => {
    if (measuring) {
      hoverRef.current(null)
      return
    }
    setMeasurePoints([])
    setMeasureIssue("none")
  }, [measuring])

  // A copied tape lands once. The live points stay if they already round to that same link.
  const savedMeasureKey = savedMeasure ? formatMeasure(savedMeasure) : ""
  React.useEffect(() => {
    if (!savedMeasure || !measuring) return
    const current = measurePointsRef.current
    if (current.length >= 2 && formatMeasure([current[0], current[1]]) === savedMeasureKey) return
    setMeasurePoints([savedMeasure[0], savedMeasure[1]])
    setMeasureIssue("none")
  }, [savedMeasure, savedMeasureKey, measuring])

  const onMeasurePick = React.useCallback((pick: SurfacePick) => {
    if (pick.status === "stale") return
    if (pick.status === "loading") {
      setMeasureIssue("loading")
      return
    }
    if (pick.status === "miss") {
      if (measurePointsRef.current.length < 2) setMeasureIssue("miss")
      return
    }
    if (process.env.NODE_ENV === "development") {
      ;(window as unknown as { __measureSource?: string }).__measureSource = pick.source
    }
    setMeasureIssue("none")
    setMeasurePoints((current) => applyMeasureClick(current, pick.point))
  }, [])

  const appliedPose = React.useRef<string | null>(null)
  React.useEffect(() => {
    if (status.kind !== "ready") {
      // The canvas was rebuilt (a new world, or the detail stream). Fly again once it is up.
      appliedPose.current = null
      return
    }
    // Back wins over a copied camera and over the fade, so the return flight is not swallowed.
    if (focusMode && !state.framedId && sessionRef.current) {
      const back = sessionRef.current.returnPose
      publishSession(null)
      homeLock.current = true
      appliedPose.current = null
      ref.current?.flyTo(back)
      return
    }
    // Let the scan finish fading over the drawing, then ease.
    if (holdOutline) return
    if (sharedPose) {
      const key = formatCamera(sharedPose)
      if (appliedPose.current !== key) {
        appliedPose.current = key
        homeLock.current = true
        // Let the doorway paint, then ease. A flight that starts before the first frame is invisible.
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (appliedPose.current === key) ref.current?.flyTo(sharedPose)
          })
        })
      }
      return
    }
    appliedPose.current = null
    if (attractRef.current && !state.framedId) return
    const anchor = state.framedId ? stats.get(state.framedId)?.anchor : undefined
    const pose = state.framedId ? (world.poses[state.framedId] ?? (anchor ? poseFromAnchor(anchor) : undefined)) : undefined
    if (pose && state.framedId) {
      if (focusMode) {
        const next = beginFocus(sessionRef.current, state.framedId, ref.current?.getPose() ?? null)
        if (next) publishSession(next)
      }
      homeLock.current = false
      ref.current?.flyTo(state.cardId ? besideCard(pose, world.cardTurn) : pose)
    } else if (!state.framedId && !homeLock.current) ref.current?.reset()
  }, [state.framedId, state.cardId, status.kind, holdOutline, stats, world, sharedPose, focusMode, publishSession])

  // Highlight: the tour's hold, else what the pointer is on, else the found object, else a single selection.
  // Focus mode keeps the framed object, so a hover does not steal the mute.
  // The tour does not select, frame or open the card — the tint is only the hold.
  const tourId = tour.highlight ? tour.objectId : null
  const framedFocus = focusMode && state.framedId != null
  const focusId = framedFocus
    ? state.framedId
    : (tourId ?? state.hoveredId ?? state.framedId ?? (state.selection.length === 1 ? state.selection[0] : null))
  const focusLook: Focus["look"] = framedFocus ? "focus" : "highlight"
  const focusObject = state.objects.find((o) => o.id === focusId)
  React.useEffect(() => {
    if (status.kind !== "ready") return
    ref.current?.focus(focusObject ? focusFor(focusObject, stats.get(focusObject.id), focusLook) : null)
  }, [focusObject, stats, status.kind, focusLook])

  // Dev only: measure poses from the console with __splat.getPose().
  React.useEffect(() => {
    if (process.env.NODE_ENV !== "development" || status.kind !== "ready") return
    ;(window as unknown as { __splat?: SplatCanvasHandle | null }).__splat = ref.current
  }, [status.kind])

  // Walk only. A part points at its cabinet; a framed object is the place when no part is open.
  const guide =
    locomotion === "walk"
      ? guideSpot({
          roomId: state.roomId,
          partNo,
          framedId: state.framedId,
          objects: state.objects,
          at: (id) => {
            const anchor = stats.get(id)?.anchor ?? world.poses[id]?.target
            return anchor ? { x: anchor[0], z: anchor[2] } : null
          },
        })
      : null

  const showOutline = status.kind === "loading" || (status.kind === "ready" && holdOutline)
  const scanSettled = status.kind === "ready" && !holdOutline

  return (
    <div className="absolute inset-0 overflow-hidden bg-scene" data-tour={tour.phase}>
      {showOutline && (
        <LoadOutline
          roomId={state.roomId}
          eyeY={world.home.position[1]}
          progress={status.kind === "loading" ? status.progress : 1}
          sizeLabel={(lodWorld ?? world.splat).sizeLabel}
        />
      )}
      <SplatCanvas
        ref={ref}
        key={lodWorld ? "lod" : "sog"}
        src={worldSrc}
        revealed={status.kind !== "loading"}
        lod={lodWorld ? { splatBudget: coarsePointer ? 1_000_000 : 0 } : undefined}
        home={world.home}
        rotation={world.rotation}
        pixelRatio={pixelRatio}
        focusDamping={focusDamping}
        locomotion={locomotion}
        bounds={bounds}
        measuring={measuring}
        sectionCut={sectionCut}
        sectionSpan={sectionSpan(PLAN_CALIBRATION[state.roomId]?.world ?? [[-4, -12], [4, 0]], world.home.position[1])}
        onMeasurePick={onMeasurePick}
        onStatus={setStatus}
        onFirstInteraction={onFirstDrag}
        onFrame={(project, view, orient) => {
          markersRef.current?.place(project)
          measureRef.current?.place(project)
          pathRef.current?.place(project, view)
          cubeRef.current?.setOrient(orient)
          onCamera?.(view)
        }}
      />

      {guide && scanSettled && (
        <FloorPath key={guide.key} ref={pathRef} target={guide} floorY={floorY(world.home.position[1])} />
      )}

      {scanSettled && (
        <SplatMarkers ref={markersRef} stats={stats} onPick={onPick} pulseId={tourId} measuring={measuring} />
      )}

      {measuring && scanSettled && <MeasureOverlay ref={measureRef} points={measurePoints} issue={measureIssue} />}

      {scanSettled && (
        <ViewCube
          ref={cubeRef}
          cardOpen={state.cardId != null}
          onFace={(face: ViewCubeFace) => {
            const pose = ref.current?.getPose()
            if (!pose) return
            homeLock.current = true
            onFirstDrag?.()
            ref.current?.flyTo(facePose(face, pose, locomotion))
          }}
          onReset={() => {
            homeLock.current = true
            onFirstDrag?.()
            ref.current?.reset()
          }}
        />
      )}

      {focusMode && focusing && state.framedId && (
        <FocusBack
          name={state.objects.find((o) => o.id === state.framedId)?.name ?? "this object"}
          onBack={() => onLeaveFocus?.()}
        />
      )}

      {status.kind === "error" && (
        <div role="alert" className="absolute inset-0 grid place-items-center p-6">
          <div className="flex max-w-sm flex-col items-start gap-3 rounded-md bg-black/80 p-4 text-scene-ink">
            <p className="flex items-center gap-2 font-medium">
              <TriangleAlertIcon aria-hidden className="size-4 text-status-low" />
              Live 3D didn&apos;t load
            </p>
            <p className="text-label text-scene-ink/70">{status.message} The still frame has the same objects.</p>
            <Button size="sm" variant="secondary" onClick={onFallback}>
              Show still frame
            </Button>
          </div>
        </div>
      )}

    </div>
  )
})
