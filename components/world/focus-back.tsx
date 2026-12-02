"use client"

import * as React from "react"
import { ArrowLeftIcon } from "lucide-react"

/**
 * Leaves focus mode. Esc does the same from anywhere that is not typing, measuring, or a dialog.
 * The button is the visible control for that.
 */
export function FocusBack({ name, onBack }: { name: string; onBack: () => void }) {
  const helpId = React.useId()
  const label = name ? `Back from ${name}` : "Back to the previous view"

  return (
    <>
      <button
        type="button"
        data-focus-back
        aria-label={label}
        aria-keyshortcuts="Escape"
        aria-describedby={helpId}
        onClick={onBack}
        className="pointer-events-auto absolute top-1/2 left-3 z-30 inline-flex min-h-11 -translate-y-1/2 items-center gap-1.5 rounded-full bg-black/75 px-3.5 text-sm font-medium text-scene-ink shadow-lg backdrop-blur-sm outline-none hover:bg-black/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <ArrowLeftIcon aria-hidden className="size-3.5" />
        Back
        <kbd className="rounded-sm bg-white/15 px-1 py-px font-sans text-[0.625rem] font-medium text-scene-ink/80">Esc</kbd>
      </button>
      <p id={helpId} className="sr-only">
        Returns the camera to where it stood before this object was framed, and restores the full colour of the
        scan. Escape does the same.
      </p>
      <p role="status" className="sr-only">
        {`Focused on ${name}. Back or Escape returns to the previous view.`}
      </p>
    </>
  )
}
