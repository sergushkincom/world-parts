"use client"

import * as React from "react"
import { useSweep } from "@/hooks/use-sweep"
import { haltSweep, tickSweep } from "@/lib/sweep-store"
import { useWorld } from "@/components/world/world-provider"

/** Advances the preview clock. A dropped server stops the pass and keeps what was found. */
export function SweepClock() {
  const { state } = useWorld()
  const statusRef = React.useRef(state.serverStatus)
  statusRef.current = state.serverStatus
  const running = useSweep()?.phase === "running"

  React.useEffect(() => {
    if (!running) return
    const tick = () => {
      if (statusRef.current === "unreachable") {
        haltSweep(Date.now(), "Server unreachable — the scan stopped. Parts already found are kept.")
        return
      }
      tickSweep(Date.now())
    }
    tick()
    const id = window.setInterval(tick, 100)
    return () => window.clearInterval(id)
  }, [running])

  return null
}
