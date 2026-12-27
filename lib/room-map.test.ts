import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { PLAN_CALIBRATION, SEED_OBJECTS, WORLDS } from "./data.ts"
import { STILL_VIEW } from "./minimap.ts"
import { calibratedBox, cameraMoved, mapFrame, roomConePoints, roomFootprints, sameAnchors } from "./room-map.ts"

const sources = (room: string) =>
  SEED_OBJECTS.filter((o) => o.room === room).map((o) => ({ id: o.id, name: o.name, polygon: o.polygon }))

function mark(room: string, id: string, anchors?: Record<string, { x: number; z: number }>) {
  const laid = roomFootprints(room as "workshop", sources(room), anchors)
  assert.ok(laid)
  const found = laid.marks.find((m) => m.id === id)
  assert.ok(found, id)
  return { laid, found }
}

describe("room footprints", () => {
  it("uses a measured pose, not the still mask, for the workshop", () => {
    const valve = mark("workshop", "obj-valve").found
    const hose = mark("workshop", "obj-hose").found
    const posed = WORLDS.workshop!.poses["obj-valve"].target
    assert.ok(Math.abs(valve.x - posed[0]) < 0.05)
    assert.ok(Math.abs(valve.z - posed[2]) < 0.05)
    // The hose is by the door. Its mask sits high in the still, which a sketch would push to the back wall.
    assert.ok(hose.z > -4)
  })

  it("keeps every shape inside the calibrated walls", () => {
    const laid = roomFootprints("workshop", sources("workshop"))
    assert.ok(laid)
    for (const shape of laid.marks) {
      assert.ok(shape.x - shape.w / 2 >= laid.box.minX - 1e-6)
      assert.ok(shape.x + shape.w / 2 <= laid.box.maxX + 1e-6)
      assert.ok(shape.z - shape.d / 2 >= laid.box.minZ - 1e-6)
      assert.ok(shape.z + shape.d / 2 <= laid.box.maxZ + 1e-6)
    }
    assert.equal(laid.marks.length, 7)
  })

  it("lets a lifted centre replace the pose", () => {
    const { found } = mark("workshop", "obj-pump", { "obj-pump": { x: 1.2, z: -8 } })
    assert.ok(Math.abs(found.x - 1.2) < 0.05)
    assert.ok(Math.abs(found.z - -8) < 0.05)
  })

  it("sketches a room that has no poses, keeping left and near", () => {
    const left = mark("production", "obj-cnc-01").found
    const far = mark("production", "obj-cnc-04").found
    const right = mark("production", "obj-cnc-05").found
    assert.ok(left.x < right.x)
    assert.ok(left.z > far.z)
    const racks = ["obj-rack-r1", "obj-rack-r2", "obj-rack-r3"].map((id) => mark("storeroom", id).found)
    assert.ok(racks[0].x < racks[1].x && racks[1].x < racks[2].x)
  })

  it("drops an object with nothing to place, and a room with no walls", () => {
    const laid = roomFootprints("workshop", [{ id: "obj-new", name: "new", polygon: null }])
    assert.equal(laid?.marks.length, 0)
    assert.equal(roomFootprints("loading", sources("workshop")), null)
    assert.equal(calibratedBox("loading"), null)
    assert.ok(calibratedBox("office"))
  })

  it("sorts shapes by name so tab order stays put", () => {
    const names = roomFootprints("workshop", sources("workshop"))!.marks.map((m) => m.name)
    assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b)))
  })
})

describe("room map frame and cone", () => {
  it("fits the workshop and keeps a long corridor wide enough", () => {
    const workshop = mapFrame(calibratedBox("workshop")!)
    assert.ok(workshop.width <= 176)
    assert.ok(workshop.height <= 148)
    assert.ok(Math.abs(workshop.width / workshop.view.w - workshop.height / workshop.view.h) < 1e-9)
    const corridor = mapFrame(calibratedBox("corridor")!)
    assert.ok(corridor.width >= 96)
    assert.ok(corridor.height <= 148)
    const cal = PLAN_CALIBRATION.corridor!
    const mid = (cal.world[0][0] + cal.world[1][0]) / 2
    assert.ok(Math.abs(corridor.view.x + corridor.view.w / 2 - mid) < 1e-9)
  })

  it("opens the cone along the look direction", () => {
    const length = 6
    const [apex, left, right] = roomConePoints(STILL_VIEW, length)
    assert.deepEqual(apex, [STILL_VIEW.x, STILL_VIEW.z])
    for (const edge of [left, right]) {
      assert.ok(Math.abs(Math.hypot(edge[0] - apex[0], edge[1] - apex[1]) - length) < 1e-6)
    }
    const midX = (left[0] + right[0]) / 2
    const midZ = (left[1] + right[1]) / 2
    assert.ok(Math.abs(midX - apex[0]) < 1e-6)
    assert.ok(midZ < apex[1])
    const spread = Math.atan2(left[0] - apex[0], apex[1] - left[1])
    assert.ok(Math.abs(Math.abs(spread) * 2 - STILL_VIEW.hfov) < 1e-6)
  })
})

describe("camera samples", () => {
  it("treats the same anchors as one update", () => {
    const a = { "obj-pump": { x: 1, z: -2 } }
    assert.equal(sameAnchors(a, { "obj-pump": { x: 1, z: -2 } }), true)
    assert.equal(sameAnchors(a, { "obj-pump": { x: 1.1, z: -2 } }), false)
    assert.equal(sameAnchors(a, {}), false)
  })

  it("ignores a nudge smaller than the dot", () => {
    const view = { ...STILL_VIEW }
    assert.equal(cameraMoved(view, { ...view, x: view.x + 0.01 }), false)
    assert.equal(cameraMoved(view, { ...view, x: view.x + 0.05 }), true)
    assert.equal(cameraMoved(view, { ...view, fx: 0.2, fz: -0.98 }), true)
  })
})
