"use client"

import * as React from "react"
import { OBJECT_PALETTE } from "@/lib/data"
import {
  CONNECTOR_STABLE_MS,
  connectorPath,
  connectorProgress,
  connectorReady,
  markerHeldStill,
  objectAnchor,
  pointOnConnector,
  rectVisible,
  rowAnchor,
  type ConnectorPoint,
} from "@/lib/split-connector"
import { useWorld } from "@/components/world/world-provider"

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

function paneBox(el: HTMLElement | null) {
  return el?.getBoundingClientRect() ?? null
}

function visibleMatch(root: HTMLElement, selector: string) {
  return [...root.querySelectorAll<HTMLElement>(selector)].find((el) => el.getClientRects().length > 0) ?? null
}

function selectedRow(root: HTMLElement, part: string) {
  return visibleMatch(root, `[data-part="${CSS.escape(part)}"]`)
}

function objectMarker(root: HTMLElement, objectId: string) {
  const id = CSS.escape(objectId)
  return visibleMatch(root, `button[data-object="${id}"], span[data-object="${id}"]`)
}

/**
 * Overlay on the split pane. Reads the selected row and the object marker every
 * frame, so the line follows a scroll, a divider drag, or a camera orbit.
 * React state only turns the stroke on; the path itself is written to the SVG.
 */
export function SplitConnector({
  paneRef,
  part,
  hasScan,
}: {
  paneRef: React.RefObject<HTMLElement | null>
  part: string | null
  hasScan: boolean
}) {
  const { state } = useWorld()
  const svgRef = React.useRef<SVGSVGElement>(null)
  const haloRef = React.useRef<SVGPathElement>(null)
  const lineRef = React.useRef<SVGPathElement>(null)
  const fromDotRef = React.useRef<SVGCircleElement>(null)
  const toDotRef = React.useRef<SVGCircleElement>(null)
  const tipRef = React.useRef<SVGCircleElement>(null)

  const objectId =
    (state.framedId && state.objects.some((o) => o.id === state.framedId) ? state.framedId : null) ??
    (state.selection.length === 1 ? state.selection[0] : null)
  const object = objectId ? state.objects.find((o) => o.id === objectId) : undefined
  const color = object ? OBJECT_PALETTE[object.colorIndex % OBJECT_PALETTE.length] : "#e9eaec"

  const partRef = React.useRef(part)
  const scanRef = React.useRef(hasScan)
  const objectIdRef = React.useRef(objectId)
  const colorRef = React.useRef(color)
  partRef.current = part
  scanRef.current = hasScan
  objectIdRef.current = objectId
  colorRef.current = color

  const drawnFor = React.useRef<string | null>(null)

  React.useEffect(() => {
    let raf = 0
    let lastMarker: ConnectorPoint | null = null
    let stillSince = 0
    let drawStarted = 0
    let arrived = false
    let lastKey = ""

    const hide = () => {
      const svg = svgRef.current
      if (!svg) return
      svg.setAttribute("data-visible", "false")
      svg.setAttribute("data-draw", "0")
      svg.style.visibility = "hidden"
    }

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const pane = paneRef.current
      const svg = svgRef.current
      const box = paneBox(pane)
      if (!pane || !svg || !box || box.width < 2 || box.height < 2) {
        hide()
        return
      }

      svg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`)

      const currentPart = partRef.current
      const currentObject = objectIdRef.current
      const key = `${currentPart ?? ""}:${currentObject ?? ""}:${scanRef.current ? "1" : "0"}`
      if (key !== lastKey) {
        lastKey = key
        lastMarker = null
        stillSince = 0
        arrived = drawnFor.current != null && drawnFor.current !== "" && Boolean(currentPart && currentObject && scanRef.current)
        drawStarted = arrived ? now - 10_000 : 0
        if (!currentPart || !currentObject || !scanRef.current) {
          drawnFor.current = null
          arrived = false
        }
      }

      const row = currentPart ? selectedRow(pane, currentPart) : null
      const marker = currentObject ? objectMarker(pane, currentObject) : null
      const list = pane.querySelector<HTMLElement>("[data-split-list]")
      const stage = pane.querySelector<HTMLElement>("[data-split-stage]")
      const rowBox = row?.getBoundingClientRect()
      const markerBox = marker?.getBoundingClientRect()
      const listBox = list?.getBoundingClientRect()
      const stageBox = stage?.getBoundingClientRect()
      const stacked = window.matchMedia("(max-width: 899px)").matches
      // The line is for the side-by-side layout: it crosses the divider. Stacked panes have none.
      if (stacked) {
        hide()
        return
      }

      const rowVisible = Boolean(rowBox && listBox && rectVisible(rowBox, listBox))
      const objectVisible = Boolean(
        markerBox &&
          stageBox &&
          marker &&
          marker.getClientRects().length > 0 &&
          getComputedStyle(marker).visibility !== "hidden" &&
          rectVisible(markerBox, stageBox),
      )

      if (
        !connectorReady({
          hasScan: scanRef.current,
          part: currentPart,
          objectId: currentObject,
          rowVisible,
          objectVisible,
        }) ||
        !rowBox ||
        !markerBox
      ) {
        hide()
        lastMarker = markerBox ? objectAnchor(markerBox, box) : null
        stillSince = 0
        if (!scanRef.current || !currentPart) {
          arrived = false
          drawnFor.current = null
        }
        return
      }

      const from = rowAnchor(rowBox, box, stacked)
      const to = objectAnchor(markerBox, box)
      const reduced = prefersReducedMotion()

      if (!arrived) {
        if (reduced) {
          arrived = true
          drawStarted = now
        } else if (markerHeldStill(lastMarker, to)) {
          if (!stillSince) stillSince = now
          if (now - stillSince >= CONNECTOR_STABLE_MS) {
            arrived = true
            drawStarted = now
          }
        } else {
          stillSince = 0
        }
        lastMarker = to
        if (!arrived) {
          hide()
          return
        }
      } else {
        lastMarker = to
      }

      const progress = connectorProgress(now - drawStarted, reduced)
      const d = connectorPath(from, to, stacked)
      const stroke = colorRef.current
      haloRef.current?.setAttribute("d", d)
      lineRef.current?.setAttribute("d", d)
      lineRef.current?.setAttribute("stroke", stroke)
      for (const path of [haloRef.current, lineRef.current]) {
        if (!path) continue
        path.style.strokeDasharray = "1"
        path.style.strokeDashoffset = String(1 - progress)
      }

      const placeDot = (el: SVGCircleElement | null, at: ConnectorPoint, fill: string, show: boolean) => {
        if (!el) return
        el.setAttribute("cx", String(at.x))
        el.setAttribute("cy", String(at.y))
        el.setAttribute("fill", fill)
        el.style.opacity = show ? "1" : "0"
      }
      placeDot(fromDotRef.current, from, stroke, progress > 0.02)
      placeDot(toDotRef.current, to, stroke, progress >= 1)
      const tip = pointOnConnector(from, to, stacked, progress)
      placeDot(tipRef.current, tip, stroke, progress > 0.02 && progress < 1)

      svg.style.visibility = "visible"
      svg.setAttribute("data-visible", "true")
      svg.setAttribute("data-draw", progress.toFixed(3))
      svg.setAttribute("data-connector-part", currentPart ?? "")
      svg.setAttribute("data-connector-object", currentObject ?? "")
      if (progress >= 1) drawnFor.current = key
    }

    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [paneRef])

  return (
    <svg
      ref={svgRef}
      data-split-connector=""
      data-visible="false"
      data-draw="0"
      aria-hidden
      className="pointer-events-none invisible absolute inset-0 z-30 h-full w-full overflow-visible"
    >
      <path
        ref={haloRef}
        fill="none"
        stroke="rgba(8,9,11,0.55)"
        strokeWidth="3.5"
        strokeLinecap="round"
        pathLength={1}
      />
      <path ref={lineRef} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" pathLength={1} />
      <circle ref={fromDotRef} r="3" opacity="0" />
      <circle ref={toDotRef} r="3.25" opacity="0" />
      <circle ref={tipRef} r="2.5" opacity="0" />
    </svg>
  )
}
