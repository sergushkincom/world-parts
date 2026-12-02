"use client"

import * as React from "react"
import { GAUSSIAN_VIEWS } from "@/lib/data"
import { useShortcutLearning } from "@/hooks/use-shortcut-learning"
import { DRAWABLE, useWorld } from "@/components/world/world-provider"

const SKIP_INSIDE = "input, textarea, select, [contenteditable='true'], [role='menu'], [role='dialog'], [role='alertdialog'], [role='slider'], [data-minimap-handle]"

/**
 * Global keys: G goes to the open object, otherwise segments, / focuses search,
 * Esc steps out (focused object → card → selection → plant), ↑/↓ move through the list (and the open card),
 * Space toggles, 1/2/3 switch Gaussian view.
 */
export function useWorldShortcuts({
  onEscapeRoot,
  exitFocus,
}: {
  onEscapeRoot?: () => void
  /** Live focus is on. Restores the previous camera and look. True when it did. */
  exitFocus?: () => boolean
} = {}) {
  const world = useWorld()
  const worldRef = React.useRef(world)
  worldRef.current = world
  const escapeRootRef = React.useRef(onEscapeRoot)
  escapeRootRef.current = onEscapeRoot
  const exitFocusRef = React.useRef(exitFocus)
  exitFocusRef.current = exitFocus
  const { noteKey } = useShortcutLearning()
  const noteKeyRef = React.useRef(noteKey)
  noteKeyRef.current = noteKey

  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement
      if (target.closest?.(SKIP_INSIDE)) return
      if (document.querySelector("[role='alertdialog'], [role='menu']")) return

      const { state, segmentDraft, clearSelection, closeCard, focusRow, select, frame, openCard, setView, conceptInputRef } =
        worldRef.current
      const onRow = target.dataset?.objectRow !== undefined
      const onBody = target === document.body

      switch (e.key) {
        case "g":
        case "G": {
          e.preventDefault()
          const open = state.cardId ? state.objects.find((o) => o.id === state.cardId) : undefined
          if (open && DRAWABLE.includes(open.status)) {
            select(open.id, "only")
            frame(open.id)
          } else segmentDraft()
          noteKeyRef.current("go")
          return
        }
        case "/":
          e.preventDefault()
          conceptInputRef.current?.focus()
          conceptInputRef.current?.select()
          noteKeyRef.current("search")
          return
        case "Escape":
          e.preventDefault()
          noteKeyRef.current("escape")
          if (exitFocusRef.current?.()) return
          if (state.cardId) closeCard()
          else if (state.selection.length || state.framedId) clearSelection()
          else escapeRootRef.current?.()
          return
        case "ArrowDown":
        case "ArrowUp": {
          const cardOpen = Boolean(state.cardId)
          if (!onRow && !onBody && !cardOpen) return
          const ids = state.objects.map((o) => o.id)
          if (!ids.length) return
          e.preventDefault()
          const current = ids.indexOf((cardOpen ? state.cardId : state.activeId) ?? "")
          const step = e.key === "ArrowDown" ? 1 : -1
          const next = current === -1 ? 0 : Math.min(ids.length - 1, Math.max(0, current + step))
          if (next === current) return
          if (e.shiftKey) {
            select(ids[next], "range")
            focusRow(ids[next])
            noteKeyRef.current("extend")
            return
          }
          if (cardOpen) {
            select(ids[next], "only")
            const nextObject = state.objects.find((o) => o.id === ids[next])
            openCard(ids[next], state.cardTab)
            if (nextObject && DRAWABLE.includes(nextObject.status)) frame(ids[next])
            focusRow(ids[next])
            noteKeyRef.current("prev-next")
            return
          }
          focusRow(ids[next])
          noteKeyRef.current("prev-next")
          return
        }
        case " ":
          if (onBody && state.activeId) {
            e.preventDefault()
            select(state.activeId, "toggle")
            noteKeyRef.current("toggle")
          }
          return
        default: {
          const view = GAUSSIAN_VIEWS.find((v) => v.key === e.key)
          if (view && state.selection.length) {
            e.preventDefault()
            setView(view.id)
            noteKeyRef.current(view.id)
          }
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])
}
