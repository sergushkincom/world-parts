"use client"

import * as React from "react"
import { MapIcon, Minimize2Icon } from "lucide-react"
import { OBJECT_PALETTE, ROOMS, STORAGE_KEYS, type RoomId } from "@/lib/data"
import { STILL_VIEW, type CameraView } from "@/lib/minimap"
import {
  cameraMoved,
  mapFrame,
  roomConePath,
  roomFootprints,
  type FloorPoint,
  type MapFrame,
} from "@/lib/room-map"
import { readJSON, writeJSON } from "@/lib/storage"
import { cn } from "@/lib/utils"
import { useMediaQuery } from "@/hooks/use-media-query"
import { DRAWABLE, useWorld } from "@/components/world/world-provider"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

export type RoomMapHandle = { setCamera: (view: CameraView) => void }

type Props = {
  roomId: RoomId
  /** Live 3D is up: the cone follows the camera. The still frame keeps the door view. */
  live: boolean
  /** Centres lifted from the splats. They replace a pose or a still-frame sketch. */
  anchors: Record<string, FloorPoint>
  /** Walk on a touch screen puts a stick in this corner. */
  walking: boolean
}

const CARD = "rgba(12, 38, 66, 0.92)"
const ACTIVE = "#5aa2ff"
/** About twelve samples a second. The live view reports every frame; the map keeps the latest. */
const CAMERA_FRAME_MS = 80
const WIDE_QUERY = "(min-width: 900px)"

function isBoolean(value: unknown): value is boolean {
  return value === true || value === false
}

function stopScene(e: React.SyntheticEvent) {
  e.stopPropagation()
}

/**
 * Objects in the room, seen from above, with the camera as a dot and a cone.
 * Click, or Enter, frames the object: Live 3D flies with the focus-mode camera, which jumps when the
 * viewer prefers reduced motion. The still frame cuts across. Nothing here is animated.
 */
export const RoomObjectMap = React.forwardRef<RoomMapHandle, Props>(function RoomObjectMap(
  { roomId, live, anchors, walking },
  ref,
) {
  const { state, select, frame, openCard } = useWorld()
  const coarse = useMediaQuery("(pointer: coarse)")
  const room = ROOMS.find((r) => r.id === roomId)
  const reactId = React.useId().replace(/:/g, "")
  const [collapsed, setCollapsed] = React.useState(false)
  const collapsedRef = React.useRef(false)
  collapsedRef.current = collapsed
  const [tabId, setTabId] = React.useState<string | null>(null)
  const cardRef = React.useRef<HTMLDivElement>(null)
  const showRef = React.useRef<HTMLButtonElement>(null)
  const hideRef = React.useRef<HTMLButtonElement>(null)
  const focusIntent = React.useRef<"show" | "map" | null>(null)
  const framedRef = React.useRef(state.framedId)
  framedRef.current = state.framedId
  const coneRef = React.useRef<SVGPathElement>(null)
  const dotRef = React.useRef<SVGGElement>(null)
  const frameRef = React.useRef<MapFrame | null>(null)
  const viewRef = React.useRef<CameraView>(STILL_VIEW)
  const pending = React.useRef<CameraView | null>(null)
  const painted = React.useRef(false)
  const timer = React.useRef(0)

  const sources = React.useMemo(
    () =>
      state.objects
        .filter((o) => DRAWABLE.includes(o.status))
        .map((o) => ({ id: o.id, name: o.name, polygon: o.polygon })),
    [state.objects],
  )
  const laid = React.useMemo(() => roomFootprints(roomId, sources, anchors), [roomId, sources, anchors])
  const frameBox = React.useMemo(() => (laid ? mapFrame(laid.box) : null), [laid])
  const colorOf = React.useMemo(() => {
    const map = new Map<string, string>()
    for (const object of state.objects) map.set(object.id, OBJECT_PALETTE[object.colorIndex % OBJECT_PALETTE.length])
    return map
  }, [state.objects])
  frameRef.current = frameBox

  const paint = React.useCallback(() => {
    const box = frameRef.current
    const cone = coneRef.current
    const dot = dotRef.current
    if (!box || !cone || !dot || collapsedRef.current) return
    const view = viewRef.current
    const reach = Math.hypot(box.box.maxX - box.box.minX, box.box.maxZ - box.box.minZ)
    cone.setAttribute("d", roomConePath(view, reach))
    dot.setAttribute("transform", `translate(${view.x.toFixed(2)} ${view.z.toFixed(2)})`)
  }, [])

  const flush = React.useCallback(() => {
    timer.current = 0
    const next = pending.current
    if (!next) return
    pending.current = null
    if (painted.current && !cameraMoved(viewRef.current, next)) return
    viewRef.current = next
    painted.current = true
    paint()
  }, [paint])

  const setCamera = React.useCallback(
    (view: CameraView) => {
      if (!live) return
      pending.current = { x: view.x, z: view.z, fx: view.fx, fz: view.fz, hfov: view.hfov }
      if (timer.current) return
      timer.current = window.setTimeout(flush, CAMERA_FRAME_MS)
    },
    [flush, live],
  )
  React.useImperativeHandle(ref, () => ({ setCamera }), [setCamera])

  React.useEffect(() => () => window.clearTimeout(timer.current), [])

  React.useLayoutEffect(() => {
    const stored = readJSON(STORAGE_KEYS.roomMap, isBoolean)
    const narrow = !window.matchMedia(WIDE_QUERY).matches
    setCollapsed(stored.value ?? narrow)
  }, [])

  React.useLayoutEffect(() => {
    window.clearTimeout(timer.current)
    timer.current = 0
    pending.current = null
    viewRef.current = STILL_VIEW
    painted.current = true
    paint()
  }, [roomId, paint])

  React.useLayoutEffect(() => {
    if (live) return
    window.clearTimeout(timer.current)
    timer.current = 0
    pending.current = null
    viewRef.current = STILL_VIEW
    painted.current = true
    paint()
  }, [live, paint])

  React.useLayoutEffect(() => {
    if (!collapsed) paint()
  }, [collapsed, frameBox, paint])

  React.useEffect(() => {
    const intent = focusIntent.current
    focusIntent.current = null
    if (intent === "show") showRef.current?.focus()
    if (intent === "map") {
      const current = framedRef.current
      const target = cardRef.current?.querySelector<HTMLButtonElement>(
        current ? `[data-room-object="${CSS.escape(current)}"]` : "[data-room-object]",
      )
      ;(target ?? hideRef.current)?.focus()
    }
  }, [collapsed])

  const fly = (id: string) => {
    select(id, "only")
    frame(id)
    openCard(id, "part")
  }

  const setOpen = (open: boolean) => {
    focusIntent.current = open ? "map" : "show"
    setCollapsed(!open)
    writeJSON(STORAGE_KEYS.roomMap, !open)
  }

  if (!room || !laid || !frameBox) return null

  const marks = laid.marks
  const tab =
    (tabId && marks.some((m) => m.id === tabId) ? tabId : null) ??
    (state.framedId && marks.some((m) => m.id === state.framedId) ? state.framedId : null) ??
    marks[0]?.id ??
    null
  const framed = marks.find((m) => m.id === state.framedId)
  const shift = walking && coarse
  const place = cn("pointer-events-auto absolute above-pill z-10", shift ? "left-[9.25rem]" : "left-3")

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" || e.key === "Tab") return
    const ids = marks.map((m) => m.id)
    if (!ids.length) {
      e.stopPropagation()
      return
    }
    const current = (e.target as HTMLElement).dataset?.roomObject
    const index = Math.max(0, ids.indexOf(current ?? tab ?? ""))
    let next = index
    if (e.key === "ArrowDown" || e.key === "ArrowRight") next = Math.min(ids.length - 1, index + 1)
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") next = Math.max(0, index - 1)
    else if (e.key === "Home") next = 0
    else if (e.key === "End") next = ids.length - 1
    else {
      e.stopPropagation()
      return
    }
    e.preventDefault()
    e.stopPropagation()
    const id = ids[next]
    if (!id) return
    setTabId(id)
    e.currentTarget.querySelector<HTMLButtonElement>(`[data-room-object="${CSS.escape(id)}"]`)?.focus()
  }

  if (collapsed) {
    return (
      <div ref={cardRef} data-room-map className={place} onPointerDown={stopScene} onWheel={stopScene}>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              ref={showRef}
              type="button"
              aria-expanded={false}
              aria-label={`Show the ${room.name} room map`}
              className="grid size-11 place-items-center rounded-full text-white shadow-lg outline-none hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              style={{ background: CARD }}
              onClick={() => setOpen(true)}
            >
              <MapIcon aria-hidden className="size-5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top">Room map</TooltipContent>
        </Tooltip>
      </div>
    )
  }

  const { view } = frameBox
  const dot = 4.5 * frameBox.metresPerPx

  return (
    <div
      ref={cardRef}
      data-room-map
      className={cn(place, "rounded-xl border border-white/16 p-2 text-white shadow-lg select-none")}
      style={{ background: CARD, width: frameBox.width + 16 }}
      onPointerDown={stopScene}
      onPointerMove={stopScene}
      onPointerUp={stopScene}
      onWheel={stopScene}
    >
      <div className="mb-1.5 flex items-center gap-1">
        <span
          className={cn(
            "min-w-0 flex-1 truncate font-mono text-[10px] tracking-wide text-white/70",
            !framed && "uppercase",
          )}
        >
          {framed ? framed.name : "Room map"}
        </span>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              ref={hideRef}
              type="button"
              aria-expanded
              aria-controls={`${reactId}-objects`}
              aria-label="Hide room map"
              className="grid size-6 place-items-center rounded-md text-white/75 outline-none hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white max-panel:size-11"
              onClick={() => setOpen(false)}
            >
              <Minimize2Icon aria-hidden className="size-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top">Hide room map</TooltipContent>
        </Tooltip>
      </div>

      <div
        id={`${reactId}-objects`}
        role="group"
        aria-label={`${room.name} room map`}
        aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Enter"
        className="relative"
        style={{ width: frameBox.width, height: frameBox.height }}
        onKeyDown={onKeyDown}
      >
        <p className="sr-only">
          {marks.length
            ? "Each shape is an object. Arrow keys move between them. Enter flies the camera there. A dot and a cone show the camera."
            : "No objects on this map yet. A dot and a cone show the camera."}
        </p>
        <svg
          viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden
        >
          <defs>
            <clipPath id={`${reactId}-room`}>
              <rect
                x={laid.box.minX}
                y={laid.box.minZ}
                width={laid.box.maxX - laid.box.minX}
                height={laid.box.maxZ - laid.box.minZ}
              />
            </clipPath>
          </defs>
          <rect
            x={laid.box.minX}
            y={laid.box.minZ}
            width={laid.box.maxX - laid.box.minX}
            height={laid.box.maxZ - laid.box.minZ}
            fill="white"
            fillOpacity={0.05}
            stroke="white"
            strokeOpacity={0.4}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          <g clipPath={`url(#${reactId}-room)`}>
            <path ref={coneRef} fill={ACTIVE} fillOpacity={0.28} stroke={ACTIVE} strokeOpacity={0.85} strokeWidth={1} vectorEffect="non-scaling-stroke" />
          </g>
          <g ref={dotRef}>
            <circle r={dot * 2.2} fill={ACTIVE} fillOpacity={0.28} />
            <circle r={dot} fill={ACTIVE} stroke="white" strokeWidth={2} vectorEffect="non-scaling-stroke" />
          </g>
        </svg>

        {marks.map((mark) => {
          const color = colorOf.get(mark.id) ?? OBJECT_PALETTE[0]
          const current = mark.id === state.framedId
          return (
            <button
              key={mark.id}
              type="button"
              data-room-object={mark.id}
              tabIndex={mark.id === tab ? 0 : -1}
              aria-label={`Fly to ${mark.name}`}
              aria-current={current ? "true" : undefined}
              title={mark.name}
              className={cn(
                "group absolute rounded-[3px] border border-white/80 outline-none focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
                current && "z-[2] ring-2 ring-white",
              )}
              style={{
                left: `${((mark.x - view.x) / view.w) * 100}%`,
                top: `${((mark.z - view.y) / view.h) * 100}%`,
                width: `${(mark.w / view.w) * 100}%`,
                height: `${(mark.d / view.h) * 100}%`,
                minWidth: 16,
                minHeight: 16,
                transform: "translate(-50%, -50%)",
                background: color,
              }}
              onClick={(e) => {
                e.stopPropagation()
                setTabId(mark.id)
                fly(mark.id)
              }}
            >
              <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-0.5 hidden -translate-x-1/2 rounded bg-black/85 px-1 py-px text-[10px] whitespace-nowrap text-white group-focus-visible:block">
                {mark.name}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
})
