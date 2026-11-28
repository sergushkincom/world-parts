"use client"

import * as React from "react"
import {
  SECTION_MAX_METRES,
  SECTION_STEP_METRES,
  clampSectionDepth,
  sectionValueLabel,
  sectionValueText,
} from "@/lib/section"

/**
 * Depth of the section plane, in metres. 0 leaves the scan whole.
 * The slider and Reset take the keyboard. The plane itself is aimed in the live view.
 */
export function SectionCut({ depth, onDepth }: { depth: number; onDepth: (depth: number) => void }) {
  const inputId = React.useId()
  const helpId = React.useId()
  const labelId = React.useId()
  const metres = clampSectionDepth(depth)

  return (
    <div
      role="group"
      aria-labelledby={labelId}
      data-section-cut
      className="pointer-events-auto absolute bottom-[max(3.65rem,calc(env(safe-area-inset-bottom)+2.9rem))] left-1/2 z-30 flex w-[min(22rem,calc(100%-1.5rem))] -translate-x-1/2 items-center gap-2 rounded-full bg-black/75 px-3 py-1 text-scene-ink shadow-lg backdrop-blur-sm"
    >
      <label id={labelId} htmlFor={inputId} className="shrink-0 text-xs font-medium">
        Section
      </label>
      <input
        id={inputId}
        type="range"
        min={0}
        max={SECTION_MAX_METRES}
        step={SECTION_STEP_METRES}
        value={metres}
        aria-valuetext={sectionValueLabel(metres)}
        aria-describedby={helpId}
        onChange={(event) => onDepth(clampSectionDepth(Number(event.target.value)))}
        className="h-8 min-w-16 flex-1 cursor-pointer accent-white outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      />
      <span aria-hidden className="w-12 shrink-0 text-right text-xs tabular-nums">
        {sectionValueText(metres)}
      </span>
      <button
        type="button"
        aria-label="Reset section"
        disabled={metres <= 0}
        onClick={() => onDepth(0)}
        className="inline-flex h-8 shrink-0 items-center rounded-full px-2.5 text-xs font-medium text-scene-ink outline-none hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-40"
      >
        Reset
      </button>
      <p id={helpId} className="sr-only">
        Hides the scan in front of this depth so equipment behind it shows through. The plane aims along the view
        when the slider moves, then stays put while you look around. Arrow keys move it.
      </p>
    </div>
  )
}
