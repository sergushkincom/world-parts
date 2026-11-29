"use client"

import * as React from "react"
import { getSweep, subscribeSweep } from "@/lib/sweep-store"
import type { SweepJob } from "@/lib/batch-scan"

export function useSweep(): SweepJob | null {
  return React.useSyncExternalStore(subscribeSweep, getSweep, () => null)
}
