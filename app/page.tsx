import { AppShell } from "@/components/world/app-shell"
import { SweepClock } from "@/components/world/sweep-clock"
import { WorldProvider } from "@/components/world/world-provider"

export default function Page() {
  return (
    <WorldProvider>
      <SweepClock />
      <AppShell />
    </WorldProvider>
  )
}
