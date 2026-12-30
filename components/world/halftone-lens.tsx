"use client"

import * as React from "react"
import {
  LENS_NUDGE_FAR_PX,
  LENS_NUDGE_PX,
  clampLens,
  defaultLens,
  lensDiameter,
  nudgeLens,
  type LensPoint,
  type LensView,
} from "@/lib/halftone-lens"
import { createHalftoneDraw, type HalftoneDraw } from "@/lib/halftone-draw"
import { cn } from "@/lib/utils"

export type HalftoneLensHandle = {
  paint: () => void
}

type Props = {
  /** The Live 3D canvas. Read each frame; the lens does not own it. */
  source: () => HTMLCanvasElement | null
}

function viewOf(node: HTMLElement | null): LensView {
  if (!node) return { width: 0, height: 0 }
  return { width: node.clientWidth, height: node.clientHeight }
}

/**
 * A loupe over the live scan. Drag it, or focus it and use the arrow keys.
 * Inside the circle the same frame is a cream-and-ink halftone. Outside, the
 * scan is unchanged. Reduced motion drops the paper grain and the appear fade.
 */
export const HalftoneLens = React.forwardRef<HalftoneLensHandle, Props>(function HalftoneLens({ source }, ref) {
  const rootRef = React.useRef<HTMLDivElement>(null)
  const canvasRef = React.useRef<HTMLCanvasElement>(null)
  const drawRef = React.useRef<HalftoneDraw | null>(null)
  const viewRef = React.useRef<LensView>({ width: 0, height: 0 })
  const centerRef = React.useRef<LensPoint>({ x: 0, y: 0 })
  const placed = React.useRef(false)
  const drag = React.useRef<{ id: number; dx: number; dy: number } | null>(null)
  const [center, setCenter] = React.useState<LensPoint>({ x: 0, y: 0 })
  const [size, setSize] = React.useState(0)
  const [ready, setReady] = React.useState(false)

  const applyPlace = React.useCallback((next: LensPoint, view: LensView) => {
    const clamped = clampLens(next, view)
    centerRef.current = clamped
    setCenter(clamped)
    setSize(lensDiameter(view))
  }, [])

  const paint = React.useCallback(() => {
    const canvas = canvasRef.current
    const draw = drawRef.current
    const frame = source()
    const view = viewRef.current
    if (!canvas || !draw || !frame || view.width < 2 || view.height < 2) return
    const diameter = lensDiameter(view)
    draw.paint(frame, { x: centerRef.current.x, y: centerRef.current.y, size: diameter }, view)
    if (!ready) setReady(true)
  }, [ready, source])

  React.useImperativeHandle(ref, () => ({ paint }), [paint])

  React.useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const draw = createHalftoneDraw(canvas)
    drawRef.current = draw
    return () => {
      draw.dispose()
      drawRef.current = null
    }
  }, [])

  React.useLayoutEffect(() => {
    const root = rootRef.current
    const host = root?.parentElement
    if (!host) return
    const measure = () => {
      const view = viewOf(host)
      viewRef.current = view
      if (view.width < 2 || view.height < 2) return
      if (!placed.current) {
        placed.current = true
        applyPlace(defaultLens(view), view)
        return
      }
      applyPlace(centerRef.current, view)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(host)
    return () => observer.disconnect()
  }, [applyPlace])

  React.useEffect(() => {
    let frame = 0
    const tick = () => {
      paint()
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [paint])

  const onPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    const host = rootRef.current?.parentElement
    if (!host) return
    const box = host.getBoundingClientRect()
    drag.current = {
      id: event.pointerId,
      dx: event.clientX - box.left - centerRef.current.x,
      dy: event.clientY - box.top - centerRef.current.y,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const held = drag.current
    if (!held || held.id !== event.pointerId) return
    event.preventDefault()
    event.stopPropagation()
    const host = rootRef.current?.parentElement
    if (!host) return
    const box = host.getBoundingClientRect()
    applyPlace(
      { x: event.clientX - box.left - held.dx, y: event.clientY - box.top - held.dy },
      viewRef.current,
    )
  }

  const endDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (drag.current?.id !== event.pointerId) return
    drag.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const step = event.shiftKey ? LENS_NUDGE_FAR_PX : LENS_NUDGE_PX
    let dx = 0
    let dy = 0
    if (event.key === "ArrowLeft") dx = -step
    else if (event.key === "ArrowRight") dx = step
    else if (event.key === "ArrowUp") dy = -step
    else if (event.key === "ArrowDown") dy = step
    else if (event.key === "Home") {
      event.preventDefault()
      applyPlace(defaultLens(viewRef.current), viewRef.current)
      return
    } else return
    event.preventDefault()
    applyPlace(nudgeLens(centerRef.current, dx, dy, viewRef.current), viewRef.current)
  }

  const diameter = size || 0

  return (
    <div ref={rootRef} className="pointer-events-none absolute inset-0 z-[15]" data-halftone-lens>
      <button
        type="button"
        aria-label="Halftone lens. Drag to move it over the scan. Arrow keys nudge. Home returns it."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={onKeyDown}
        className={cn(
          "halftone-lens pointer-events-auto absolute touch-none rounded-full outline-none",
          "cursor-grab active:cursor-grabbing",
          "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white",
          ready ? "opacity-100" : "opacity-0",
        )}
        style={{
          width: diameter,
          height: diameter,
          left: center.x - diameter / 2,
          top: center.y - diameter / 2,
        }}
      >
        <canvas ref={canvasRef} aria-hidden className="absolute inset-0 size-full rounded-full" />
        <span aria-hidden className="halftone-lens-glass pointer-events-none absolute inset-0 rounded-full" />
      </button>
    </div>
  )
})
