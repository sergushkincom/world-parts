"use client"

import * as React from "react"
import { ROOMS, type RoomId } from "@/lib/data"
import type { LocomotionMode } from "@/lib/walk"
import { formatCamera, formatCut, formatMeasure, parseCamera, parseCut, parseMeasure, parseMove } from "@/lib/view-link"

/** Level 0 parts list, or list + 3D side by side (what a wide screen opens on) · Level 1 plan · Level 2 room. */
export type Route =
  | { level: "parts"; q: string; part?: string | null }
  | { level: "split"; q: string; part?: string | null }
  | { level: "plant"; q: string; pin?: RoomId | null }
  | {
      level: "room"
      room: RoomId
      object: string | null
      part?: string | null
      q: string
      cam?: string | null
      /** Walk or Orbit from a copied view. Missing on an older link, which opens in Orbit. */
      move?: LocomotionMode | null
      /** `axis,metres` from a copied view. Missing on an older link, which leaves the scan whole. */
      cut?: string | null
      /** Two tape ends from a copied view. Missing on an older link, which has no measurement. */
      measure?: string | null
    }

export const ROUTE_EVENT = "world-parts:routechange"

export function parseRoute(search: string): Route {
  const params = new URLSearchParams(search)
  const q = params.get("q") ?? ""
  const part = params.get("part")
  const room = ROOMS.find((r) => r.id === params.get("room") && r.scanned)
  if (room) {
    const pose = parseCamera(params.get("cam"))
    const cut = parseCut(params.get("cut"))
    const measure = parseMeasure(params.get("measure"))
    return {
      level: "room",
      room: room.id,
      object: params.get("object"),
      part,
      q,
      cam: pose ? formatCamera(pose) : null,
      move: parseMove(params.get("move")),
      cut: cut ? formatCut(cut) : null,
      measure: measure ? formatMeasure(measure) : null,
    }
  }
  if (params.get("view") === "split") return { level: "split", q, part }
  if (params.get("view") === "plant") {
    const pin = ROOMS.find((r) => r.id === params.get("pin"))?.id ?? null
    return { level: "plant", q, pin }
  }
  return { level: "parts", q, part }
}

export function formatRoute(route: Route): string {
  const params = new URLSearchParams()
  if (route.level === "room") {
    params.set("room", route.room)
    if (route.object) params.set("object", route.object)
    if (route.part) params.set("part", route.part)
    if (route.cam) params.set("cam", route.cam)
    if (route.move) params.set("move", route.move)
    if (route.cut) params.set("cut", route.cut)
    if (route.measure) params.set("measure", route.measure)
  } else if (route.level === "plant") {
    params.set("view", "plant")
    if (route.pin) params.set("pin", route.pin)
  } else {
    if (route.level === "split") params.set("view", "split")
    if (route.part) params.set("part", route.part)
  }
  if (route.q.trim()) params.set("q", route.q.trim())
  // A bare address means "not chosen yet" and opens Split on a wide screen, so a chosen List says so.
  if (route.level === "parts" && params.size === 0) params.set("view", "list")
  // Commas are the camera's own separators. Leave them readable in a link someone will paste.
  const body = params.toString().replace(/%2C/gi, ",")
  return body ? `?${body}` : ""
}

// Links from the earlier hash-based routing (`#room=workshop&q=pump`) would leave an
// invalid-selector hash in the URL; move those params into the query string once on load.
function migrateLegacyHash() {
  const hash = window.location.hash.slice(1)
  if (!hash.includes("=") && hash !== "plant") return
  const legacy = new URLSearchParams(hash.replace(/^plant&?/, ""))
  if (hash.startsWith("plant") && !legacy.has("room")) legacy.set("view", "plant")
  const route = parseRoute(legacy.toString())
  window.history.replaceState(null, "", `${window.location.pathname}${formatRoute(route)}`)
}

const ROUTE_PARAMS = ["room", "view", "part", "q"]
/** Same width as the `panel` breakpoint: under it the list and the room no longer fit side by side. */
const WIDE = "(min-width: 900px)"
let landedOnSplit = false

/** The first visit on a wide screen shows the room next to the list. Any link that names a view keeps it. */
function openOnSplit() {
  const params = new URLSearchParams(window.location.search)
  if (ROUTE_PARAMS.some((name) => params.has(name)) || !window.matchMedia(WIDE).matches) return
  landedOnSplit = true
  navigate({ level: "split", q: "" }, { replace: true })
}

/** Split that nobody asked for yet: show the still frame, and leave the 3D download to a click. */
export const isLandingSplit = () => landedOnSplit

if (typeof window !== "undefined") migrateLegacyHash()

function subscribe(onChange: () => void) {
  const onHashChange = () => {
    migrateLegacyHash()
    onChange()
  }
  window.addEventListener("popstate", onChange)
  window.addEventListener("hashchange", onHashChange)
  window.addEventListener(ROUTE_EVENT, onChange)
  return () => {
    window.removeEventListener("popstate", onChange)
    window.removeEventListener("hashchange", onHashChange)
    window.removeEventListener(ROUTE_EVENT, onChange)
  }
}

/**
 * The route lives in the query string, not the hash: the hash would have to be a valid CSS
 * selector, since anchor-scroll handlers pass it to `querySelector`. Every view stays linkable
 * and the back button walks back through levels. `replace` skips adding a history entry
 * (used while typing a search).
 */
export function navigate(route: Route, { replace = false } = {}) {
  if (route.level !== "split") landedOnSplit = false
  const search = formatRoute(route)
  if (window.location.search === search) return
  const url = `${window.location.pathname}${search}`
  if (replace) window.history.replaceState(null, "", url)
  else window.history.pushState(null, "", url)
  window.dispatchEvent(new Event(ROUTE_EVENT))
}

export function useHashRoute(): Route {
  const search = React.useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => "",
  )
  // After hydration, not at import: Next writes its own copy of the address while it hydrates.
  React.useLayoutEffect(openOnSplit, [])
  return React.useMemo(() => parseRoute(search), [search])
}
