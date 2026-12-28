import assert from "node:assert/strict"
import { describe, it } from "node:test"
import {
  CONNECTOR_DRAW_MS,
  CONNECTOR_STABLE_PX,
  connectorHasScan,
  connectorPath,
  connectorProgress,
  connectorReady,
  easeOut,
  markerHeldStill,
  objectAnchor,
  pointOnConnector,
  rectVisible,
  rowAnchor,
} from "./split-connector.ts"

describe("when the connector may draw", () => {
  it("draws only when the room has a scan and both ends are on screen", () => {
    assert.equal(
      connectorReady({
        hasScan: true,
        part: "SEL-25",
        objectId: "obj-cabinet",
        rowVisible: true,
        objectVisible: true,
      }),
      true,
    )
  })

  it("draws nothing for a room with no scan", () => {
    assert.equal(connectorHasScan(false), false)
    assert.equal(
      connectorReady({
        hasScan: false,
        part: "GRS-400",
        objectId: "obj-cabinet",
        rowVisible: true,
        objectVisible: true,
      }),
      false,
    )
  })

  it("draws nothing until a row and an object are both chosen", () => {
    assert.equal(
      connectorReady({
        hasScan: true,
        part: null,
        objectId: "obj-pump",
        rowVisible: true,
        objectVisible: true,
      }),
      false,
    )
    assert.equal(
      connectorReady({
        hasScan: true,
        part: "SEL-25",
        objectId: null,
        rowVisible: true,
        objectVisible: true,
      }),
      false,
    )
  })
})

describe("draw progress", () => {
  it("stays at the row until the camera has arrived, then eases to the object", () => {
    assert.equal(connectorProgress(0, false), 0)
    assert.ok(connectorProgress(CONNECTOR_DRAW_MS / 2, false) > 0.5)
    assert.equal(connectorProgress(CONNECTOR_DRAW_MS, false), 1)
  })

  it("shows the finished line at once when motion is reduced", () => {
    assert.equal(connectorProgress(0, true), 1)
    assert.equal(connectorProgress(CONNECTOR_DRAW_MS / 2, true), 1)
  })

  it("keeps the ease inside 0 and 1", () => {
    assert.equal(easeOut(-1), 0)
    assert.equal(easeOut(2), 1)
    assert.equal(easeOut(0), 0)
    assert.equal(easeOut(1), 1)
  })
})

describe("camera arrival", () => {
  it("treats a marker that barely moves as still", () => {
    assert.equal(markerHeldStill({ x: 10, y: 10 }, { x: 10.4, y: 10.2 }), true)
    assert.equal(markerHeldStill({ x: 10, y: 10 }, { x: 10 + CONNECTOR_STABLE_PX + 1, y: 10 }), false)
    assert.equal(markerHeldStill(null, { x: 10, y: 10 }), false)
  })
})

describe("anchors and path", () => {
  const pane = { left: 100, top: 50 }
  const row = { left: 110, top: 80, right: 400, bottom: 112 }
  const marker = { left: 520, top: 200, right: 544, bottom: 224 }

  it("leaves the right edge of the row on a wide layout", () => {
    assert.deepEqual(rowAnchor(row, pane, false), { x: 300, y: 46 })
  })

  it("leaves the top of the row when the scan sits above the list", () => {
    assert.deepEqual(rowAnchor(row, pane, true), { x: 155, y: 30 })
  })

  it("meets the centre of the object marker", () => {
    assert.deepEqual(objectAnchor(marker, pane), { x: 432, y: 162 })
  })

  it("hides a row that has scrolled out of the list", () => {
    assert.equal(rectVisible({ ...row, width: 290, height: 32 }, { left: 100, top: 50, right: 400, bottom: 70 }), false)
    assert.equal(rectVisible({ ...row, width: 290, height: 32 }, { left: 100, top: 50, right: 400, bottom: 200 }), true)
  })

  it("crosses on a horizontal cubic when the panes sit side by side", () => {
    const d = connectorPath({ x: 300, y: 46 }, { x: 432, y: 162 }, false)
    assert.match(d, /^M 300 46 C /)
    const mid = pointOnConnector({ x: 0, y: 0 }, { x: 100, y: 0 }, false, 0.5)
    assert.ok(Math.abs(mid.x - 50) < 0.01)
    assert.ok(Math.abs(mid.y) < 0.01)
  })

  it("starts at the row and ends on the object", () => {
    const from = { x: 10, y: 20 }
    const to = { x: 80, y: 90 }
    assert.deepEqual(pointOnConnector(from, to, false, 0), from)
    assert.deepEqual(pointOnConnector(from, to, false, 1), to)
    assert.deepEqual(pointOnConnector(from, to, true, 0), from)
    assert.deepEqual(pointOnConnector(from, to, true, 1), to)
  })
})
