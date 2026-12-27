import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { PARTS, ROOMS, TIMING } from "./data.ts"
import {
  beginSweep,
  dismissSweep,
  getSweep,
  haltSweep,
} from "./sweep-store.ts"
import {
  countPhrase,
  estimateHeadline,
  foundInRoom,
  formatRoughTime,
  projectJob,
  revealedCount,
  roomStatusPhrase,
  scannableRooms,
  stopJob,
  sweepEstimate,
  viewAt,
  createJob,
} from "./batch-scan.ts"

const tier = { label: "sam3", secondsPerCall: 13 }
const scanned = ROOMS.filter((room) => room.scanned).map((room) => room.id)

describe("scannable rooms", () => {
  it("keeps scanned rooms in plan order and drops the rest", () => {
    assert.deepEqual(scannableRooms(["corridor", "office", "workshop", "workshop", "loading"]), [
      "workshop",
      "corridor",
    ])
    assert.deepEqual(scannableRooms(["loading", "office"]), [])
  })
})

describe("what a room finds", () => {
  it("lists a workshop spare and leaves the corridor empty", () => {
    const workshop = foundInRoom("workshop")
    assert.ok(workshop.some((part) => part.partNo === "SEL-25"))
    assert.deepEqual(
      workshop.map((part) => part.partNo),
      [...workshop.map((part) => part.partNo)].sort(),
    )
    assert.equal(foundInRoom("corridor").length, 0)
    assert.ok(foundInRoom("loading").some((part) => part.partNo === "GRS-400"))
  })

  it("counts a shared part once in the estimate and once in each room", () => {
    const estimate = sweepEstimate(scanned, tier.secondsPerCall)
    assert.equal(estimate.rooms, scanned.length)
    assert.equal(estimate.parts, 15)
    assert.equal(PARTS.length, 16)
    assert.ok(estimate.locations > estimate.parts)
    assert.equal(estimate.views, TIMING.sweepViews)
    assert.equal(estimate.seconds, scanned.length * TIMING.sweepViews * tier.secondsPerCall)
    assert.equal(estimateHeadline(estimate, "sam3"), "4 rooms · 15 parts · about 14 min on sam3")
  })

  it("ignores a room with no capture", () => {
    const estimate = sweepEstimate(["office", "loading"], 13)
    assert.equal(estimate.rooms, 0)
    assert.equal(estimate.parts, 0)
    assert.equal(estimate.seconds, 0)
  })

  it("scales the rough time with the server", () => {
    const one = sweepEstimate(["workshop"], 13)
    assert.equal(one.seconds, 16 * 13)
    assert.equal(formatRoughTime(one.seconds), "about 3.5 min")
    assert.equal(formatRoughTime(4 * 16 * 0.2), "about 13 s")
    assert.equal(formatRoughTime(4 * 16 * 1.5), "about 1.5 min")
    assert.equal(formatRoughTime(60), "about a minute")
    assert.equal(formatRoughTime(0), "under a second")
    assert.equal(countPhrase(1, "room"), "1 room")
    assert.equal(countPhrase(4, "part"), "4 parts")
  })
})

describe("progress", () => {
  it("reveals parts as the room advances, and numbers views from 1", () => {
    assert.equal(revealedCount(4, 0), 0)
    assert.equal(revealedCount(4, 0.01), 1)
    assert.equal(revealedCount(4, 1), 4)
    assert.equal(revealedCount(0, 0.5), 0)
    assert.equal(viewAt(0, 16), 1)
    assert.equal(viewAt(1, 16), 16)
    assert.equal(viewAt(0.5, 16), 8)
  })

  it("walks rooms in order and finishes them whole", () => {
    const started = 10_000
    const job = createJob(["production", "workshop"], tier, started, 1000)
    const mid = projectJob(job, started + 1000)
    assert.equal(mid.phase, "running")
    assert.equal(mid.rooms[0].status, "done")
    assert.equal(mid.rooms[0].found.length, foundInRoom("production").length)
    assert.equal(mid.rooms[1].status, "scanning")
    const done = projectJob(job, started + 2000)
    assert.equal(done.phase, "done")
    assert.equal(projectJob(done, started + 9000).phase, "done")
  })

  it("keeps finished rooms and the current room's parts when stopped", () => {
    const started = 10_000
    const job = createJob(["production", "workshop", "storeroom"], tier, started, 1000)
    const early = stopJob(job, started)
    assert.equal(early.phase, "cancelled")
    assert.equal(early.rooms[0].status, "stopped")
    assert.equal(early.rooms[0].found.length, 0)
    assert.ok(early.rooms.slice(1).every((room) => room.status === "waiting" && room.found.length === 0))
    assert.match(roomStatusPhrase(early.rooms[1], 16, "cancelled"), /Not started/)

    const later = stopJob(job, started + 1500)
    assert.equal(later.phase, "cancelled")
    assert.equal(later.rooms[0].status, "done")
    assert.equal(later.rooms[0].found.length, foundInRoom("production").length)
    assert.equal(later.rooms[1].status, "stopped")
    assert.ok(later.rooms[1].found.length > 0)
    assert.ok(later.rooms[1].found.length < foundInRoom("workshop").length)
    assert.equal(later.rooms[2].status, "waiting")
    assert.equal(later.rooms[2].found.length, 0)
    assert.equal(stopJob(later, started + 4000).phase, "cancelled")
  })

  it("records a finished pass when the last room is already done", () => {
    const started = 10_000
    const job = createJob(["workshop"], tier, started, 1000)
    const done = stopJob(job, started + 1000)
    assert.equal(done.phase, "done")
    assert.equal(done.rooms[0].status, "done")
    assert.equal(done.rooms[0].found.length, foundInRoom("workshop").length)
  })
})

describe("sweep store", () => {
  it("halts a running pass and leaves what was found", () => {
    dismissSweep()
    const started = 1_000_000
    const begun = beginSweep(["production", "workshop", "storeroom"], tier, 1000, started)
    assert.equal(begun?.phase, "running")
    assert.equal(begun?.rooms[0].status, "scanning")
    haltSweep(started + 1500)
    const current = getSweep()
    assert.equal(current?.phase, "cancelled")
    assert.equal(current?.rooms[0].status, "done")
    assert.ok((current?.rooms[0].found.length ?? 0) > 0)
    assert.equal(current?.rooms[1].status, "stopped")
    assert.equal(current?.rooms[2].status, "waiting")
    assert.equal(current?.rooms[2].found.length, 0)
    const kept = current?.rooms[0].found.map((part) => part.partNo)
    haltSweep(started + 9000)
    assert.deepEqual(getSweep()?.rooms[0].found.map((part) => part.partNo), kept)
    dismissSweep()
    assert.equal(getSweep(), null)
    assert.equal(beginSweep(["office"], tier, 1000, started), null)
  })
})
