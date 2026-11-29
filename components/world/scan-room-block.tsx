"use client"

import * as React from "react"
import { ChevronDownIcon } from "lucide-react"
import { COPY } from "@/lib/data"
import { cn } from "@/lib/utils"
import { useSweep } from "@/hooks/use-sweep"
import { BatchScan, scanButtonLabel } from "@/components/plant/batch-scan"
import { Button } from "@/components/ui/button"

/** Same batch scan as the plan, for the room you are in and any other scanned room. */
export function ScanRoomBlock() {
  const job = useSweep()
  const [open, setOpen] = React.useState(false)
  const [closedFor, setClosedFor] = React.useState<number | null>(null)
  const running = job?.phase === "running"
  const expanded = running ? job.startedAt !== closedFor : open
  const label = !expanded && job ? scanButtonLabel(job) : COPY.scanForMore

  return (
    <section aria-label="Batch scan" className="border-t px-panel-x py-2">
      <Button
        variant="link"
        size="xs"
        aria-expanded={expanded}
        aria-controls="scan-room-body"
        className="h-auto px-0 text-muted-foreground"
        onClick={() => {
          if (expanded) {
            if (running && job) setClosedFor(job.startedAt)
            setOpen(false)
          } else {
            setClosedFor(null)
            setOpen(true)
          }
        }}
      >
        {label}
        <ChevronDownIcon aria-hidden className={cn("motion-transition transition-transform", expanded && "rotate-180")} />
      </Button>
      {expanded && (
        <div id="scan-room-body" className="mt-2 pb-1">
          <BatchScan />
        </div>
      )}
    </section>
  )
}
