import assert from "node:assert/strict"
import { describe, it } from "node:test"
import {
  SNAPSHOT_HOST,
  selectedSnapshotId,
  snapshotCaption,
  snapshotCaptionLayout,
  snapshotFilename,
  snapshotObjectCaption,
} from "./snapshot.ts"

describe("snapshot caption", () => {
  it("names the selected object and always writes the site address", () => {
    assert.deepEqual(snapshotCaption("pump P-104"), { object: "pump P-104", host: SNAPSHOT_HOST })
    assert.deepEqual(snapshotCaption(null), { object: null, host: "world-parts.sergushkin.dev" })
    assert.deepEqual(snapshotCaption("  "), { object: null, host: SNAPSHOT_HOST })
  })

  it("adds the equipment number the way the object card does", () => {
    assert.equal(snapshotObjectCaption("pump", "P-104"), "pump P-104")
    assert.equal(snapshotObjectCaption("hose"), "hose")
    assert.equal(snapshotObjectCaption("  "), null)
    assert.equal(snapshotObjectCaption(null, "P-104"), null)
  })

  it("picks the open card, then the framed object, then a single selection", () => {
    assert.equal(selectedSnapshotId("obj-pump", "obj-cabinet", ["obj-hose"]), "obj-pump")
    assert.equal(selectedSnapshotId(null, "obj-cabinet", ["obj-hose"]), "obj-cabinet")
    assert.equal(selectedSnapshotId(null, null, ["obj-hose"]), "obj-hose")
    assert.equal(selectedSnapshotId(null, null, ["obj-hose", "obj-pump"]), null)
    assert.equal(selectedSnapshotId(null, null, []), null)
  })
})

describe("snapshot file", () => {
  it("names the room, and the object when one is selected", () => {
    assert.equal(snapshotFilename("workshop", null), "world-parts-workshop.png")
    assert.equal(snapshotFilename("workshop", "pump P-104"), "world-parts-workshop-pump-p-104.png")
    assert.equal(snapshotFilename("production", "CNC 03"), "world-parts-production-cnc-03.png")
  })
})

describe("snapshot caption layout", () => {
  it("keeps the bar on the image and grows it when an object is named", () => {
    const plain = snapshotCaptionLayout(1280, 720, false)
    const named = snapshotCaptionLayout(1280, 720, true)
    assert.ok(plain.top > 0)
    assert.equal(plain.top + plain.bar, 720)
    assert.ok(named.bar > plain.bar)
    assert.equal(named.top + named.bar, 720)
    const tiny = snapshotCaptionLayout(80, 40, true)
    assert.ok(tiny.pad >= 12)
    assert.ok(tiny.objectSize >= 13)
    assert.ok(tiny.hostSize >= 11)
  })
})
