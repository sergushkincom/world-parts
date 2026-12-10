"use client"

import * as React from "react"
import {
  SECTION_AXES,
  SECTION_STEP_METRES,
  clampSectionMetres,
  sectionTravel,
  sectionValueLabel,
  sectionValueText,
  type SectionAxis,
  type SectionCutState,
  type SectionSpan,
} from "@/lib/section"
import { cn } from "@/lib/utils"

const AXIS_NAME: Record<SectionAxis, string> = {
  x: "X axis",
  y: "Y axis",
  z: "Z axis",
}

// [DENYS: these three lines, if you want different words]
const AXIS_HINT: Record<SectionAxis, string> = {
  x: "Hides the +X side",
  y: "Hides above the plane",
  z: "Hides the door side",
}

/**
 * Axis and distance of the section plane. The slider, the axis and Reset take
 * the keyboard. The slider takes a touch drag. Reset clears the cut at once.
 */
export function SectionCut({
  id,
  cut,
  span,
  focusOnOpen = false,
  onChange,
}: {
  id?: string
  cut: SectionCutState
  span: SectionSpan
  /** Put the keyboard on the slider when the bar mounts. Off when a link opened it. */
  focusOnOpen?: boolean
  onChange: (cut: SectionCutState) => void
}) {
  const titleId = React.useId()
  const inputId = React.useId()
  const helpId = React.useId()
  const axisName = React.useId()
  const travel = sectionTravel(span, cut.axis)
  const metres = clampSectionMetres(cut.metres, travel)
  const fraction = travel > 0 ? metres / travel : 0

  const cutRef = React.useRef(cut)
  cutRef.current = cut
  const spanRef = React.useRef(span)
  spanRef.current = span
  const onChangeRef = React.useRef(onChange)
  onChangeRef.current = onChange
  const sliderRef = React.useRef<HTMLInputElement>(null)
  // Runs once, as the bar opens. Later renders must not pull focus back.
  const focusOnOpenRef = React.useRef(focusOnOpen)
  React.useEffect(() => {
    if (focusOnOpenRef.current) sliderRef.current?.focus({ preventScroll: true })
  }, [])
  // A blur on the slider can report the old value after Reset has finished.
  const ignoreSlider = React.useRef(false)

  const commit = (next: SectionCutState) => {
    ignoreSlider.current = false
    onChangeRef.current({
      axis: next.axis,
      metres: clampSectionMetres(next.metres, sectionTravel(spanRef.current, next.axis)),
    })
  }

  const reset = () => {
    ignoreSlider.current = true
    onChangeRef.current({ axis: cutRef.current.axis, metres: 0 })
  }

  return (
    <div
      id={id}
      role="group"
      aria-labelledby={titleId}
      data-section-cut
      data-section-axis={cut.axis}
      className="pointer-events-auto absolute left-1/2 z-30 w-[min(24rem,calc(100%-1.5rem))] -translate-x-1/2 overflow-hidden rounded-2xl bg-black/80 text-scene-ink shadow-lg backdrop-blur-md"
    >
      <div className="flex items-center gap-2 border-b border-white/10 px-2.5 py-1">
        {/* Cutting-plane mark: a heavy line and a light line, as on a drawing. */}
        <span aria-hidden className="flex w-2.5 shrink-0 flex-col justify-center gap-[3px]">
          <span className="h-[2px] rounded-full bg-scene-ink" />
          <span className="h-px rounded-full bg-scene-ink/55" />
        </span>
        <span id={titleId} className="shrink-0 text-xs font-medium">
          Section
        </span>
        <fieldset className="m-0 flex min-w-0 border-0 p-0">
          <legend className="sr-only">Axis</legend>
          <div className="flex rounded-full bg-white/10 p-0.5">
            {SECTION_AXES.map((axis) => {
              const on = cut.axis === axis
              return (
                <label
                  key={axis}
                  className={cn(
                    "relative grid h-7 w-7 cursor-pointer place-items-center rounded-full text-[11px] font-semibold tracking-wide",
                    "pointer-coarse:h-11 pointer-coarse:w-11",
                    "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-white",
                    on ? "bg-white/15 text-scene-ink" : "text-scene-ink/65 hover:bg-white/10 hover:text-scene-ink",
                  )}
                >
                  <input
                    type="radio"
                    name={axisName}
                    value={axis}
                    checked={on}
                    aria-label={AXIS_NAME[axis]}
                    onChange={() => commit({ axis, metres: cutRef.current.metres })}
                    className="absolute inset-0 cursor-pointer opacity-0"
                  />
                  <span aria-hidden className="pointer-events-none">
                    {axis.toUpperCase()}
                  </span>
                  <span
                    aria-hidden
                    className={cn(
                      "pointer-events-none absolute bottom-0.5 left-1.5 right-1.5 h-px rounded-full",
                      on ? "bg-blueprint-active" : "bg-transparent",
                    )}
                  />
                </label>
              )
            })}
          </div>
        </fieldset>
        <span className="hidden min-w-0 flex-1 truncate text-[11px] text-scene-ink/65 panel:block">
          {AXIS_HINT[cut.axis]}
        </span>
        <button
          type="button"
          aria-label="Reset section"
          disabled={metres <= 0}
          onClick={reset}
          className="pointer-coarse:h-11 ml-auto inline-flex h-7 shrink-0 items-center rounded-full px-2.5 text-xs font-medium text-scene-ink outline-none hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          Reset
        </button>
      </div>
      <div className="flex items-center gap-2 px-2.5 py-1">
        <div className="section-track" style={{ "--cut": fraction } as React.CSSProperties}>
          <span aria-hidden className="section-track-rule" />
          <span aria-hidden className="section-track-cut" />
          <input
            id={inputId}
            ref={sliderRef}
            type="range"
            min={0}
            max={travel || 0}
            step={SECTION_STEP_METRES}
            value={metres}
            disabled={travel <= 0}
            aria-label="Section position"
            aria-valuetext={`${sectionValueLabel(metres, travel)} on the ${cut.axis.toUpperCase()} axis`}
            aria-describedby={helpId}
            onPointerDown={() => {
              ignoreSlider.current = false
            }}
            onKeyDown={() => {
              ignoreSlider.current = false
            }}
            onChange={(event) => {
              if (ignoreSlider.current) return
              commit({ axis: cut.axis, metres: Number(event.target.value) })
            }}
            className="section-range"
          />
        </div>
        <span aria-hidden className="w-12 shrink-0 text-right text-xs tabular-nums">
          {sectionValueText(metres, travel)}
        </span>
      </div>
      <p id={helpId} className="sr-only">
        {AXIS_HINT[cut.axis]}. The slider moves the plane through the room. Splats it has passed disappear, and a pale
        edge marks the cut. Arrow keys, Home and End move the slider. Reset clears it. Escape closes Section and puts
        the scan back.
      </p>
    </div>
  )
}
