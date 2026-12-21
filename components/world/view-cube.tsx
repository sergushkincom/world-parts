"use client"

import * as React from "react"
import { RotateCcwIcon } from "lucide-react"
import {
  HOME_ORIENT,
  VIEW_CUBE_FACES,
  VIEW_CUBE_FACE_LABEL,
  cubeCssMatrix,
  type CameraOrient,
  type ViewCubeFace,
} from "@/lib/view-cube"
import { cn } from "@/lib/utils"

export type ViewCubeHandle = { setOrient: (orient: CameraOrient) => void }

type Props = {
  /** Desktop card is open on the right, so the cube steps left of it. */
  cardOpen: boolean
  onFace: (face: ViewCubeFace) => void
  onReset: () => void
}

/**
 * Small orientation cube in the corner of Live 3D. It copies the camera every frame
 * by writing a CSS transform, not React state. A face click looks at the scan from
 * that side. Reset returns the home view. Reduced motion is handled by the camera
 * flight, which jumps instead of easing.
 */
export const ViewCube = React.forwardRef<ViewCubeHandle, Props>(function ViewCube(
  { cardOpen, onFace, onReset },
  ref,
) {
  const cubeRef = React.useRef<HTMLDivElement>(null)

  React.useImperativeHandle(ref, () => ({
    setOrient: (orient) => {
      const cube = cubeRef.current
      if (!cube) return
      cube.style.transform = cubeCssMatrix(orient)
    },
  }))

  React.useLayoutEffect(() => {
    const cube = cubeRef.current
    if (cube) cube.style.transform = cubeCssMatrix(HOME_ORIENT)
  }, [])

  return (
    <div
      data-view-cube
      className={cn(
        "pointer-events-auto absolute z-20 flex flex-col items-center gap-1",
        "top-[max(4.5rem,calc(env(safe-area-inset-top)+3.75rem))]",
        cardOpen ? "right-3 panel:right-[calc(20rem+1.5rem)]" : "right-3",
      )}
    >
      <div className="view-cube-scene relative grid size-[4.5rem] place-items-center [--cube-half:1.55rem] panel:size-20 panel:[--cube-half:1.75rem]">
        <div
          ref={cubeRef}
          className="view-cube relative size-12 panel:size-14"
          style={{ transform: cubeCssMatrix(HOME_ORIENT) }}
        >
          {VIEW_CUBE_FACES.map((face) => (
            <button
              key={face}
              type="button"
              aria-label={`Look from the ${VIEW_CUBE_FACE_LABEL[face].toLowerCase()}`}
              onClick={(event) => {
                event.stopPropagation()
                onFace(face)
              }}
              className={cn(
                "view-cube-face absolute inset-0 grid place-items-center rounded-[3px] border border-white/30",
                "bg-[rgba(12,38,66,0.94)] text-[0.5625rem] font-semibold tracking-wide text-scene-ink uppercase",
                "shadow-sm outline-none hover:bg-[#5aa2ff] hover:text-[#0c2642]",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
                `view-cube-face-${face}`,
              )}
            >
              <span>{VIEW_CUBE_FACE_LABEL[face]}</span>
            </button>
          ))}
        </div>
      </div>
      <button
        type="button"
        aria-label="Reset view"
        aria-keyshortcuts="R"
        onClick={(event) => {
          event.stopPropagation()
          onReset()
        }}
        className="inline-flex h-7 items-center gap-1 rounded-full bg-black/75 px-2 text-[0.6875rem] font-medium text-scene-ink shadow-lg backdrop-blur-sm outline-none hover:bg-black/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white pointer-coarse:h-11 pointer-coarse:px-3"
      >
        <RotateCcwIcon aria-hidden className="size-3" />
        Reset
      </button>
    </div>
  )
})
