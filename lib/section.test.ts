import assert from "node:assert/strict"
import { describe, it } from "node:test"
import {
  SECTION_MAX_METRES,
  clampSectionDepth,
  sectionHides,
  sectionPlane,
  sectionValueLabel,
  sectionValueText,
} from "./section.ts"

const origin = { x: 0, y: 0, z: 0 }
const lookingBack = { x: 0, y: 0, z: -1 }

describe("section depth", () => {
  it("treats zero, negative and bad numbers as off", () => {
    assert.equal(clampSectionDepth(0), 0)
    assert.equal(clampSectionDepth(-2), 0)
    assert.equal(clampSectionDepth(Number.NaN), 0)
    assert.equal(clampSectionDepth(Number.POSITIVE_INFINITY), 0)
  })

  it("caps the cut at the far end of a room", () => {
    assert.equal(clampSectionDepth(4), 4)
    assert.equal(clampSectionDepth(SECTION_MAX_METRES + 3), SECTION_MAX_METRES)
  })

  it("reads off, then metres", () => {
    assert.equal(sectionValueText(0), "Off")
    assert.equal(sectionValueText(4), "4.0 m")
    assert.equal(sectionValueLabel(0), "Off")
    assert.equal(sectionValueLabel(2.5), "2.5 metres")
  })
})

describe("section plane", () => {
  it("is off at depth 0 and when the camera looks nowhere", () => {
    assert.equal(sectionPlane(origin, lookingBack, 0), null)
    assert.equal(sectionPlane(origin, { x: 0, y: 0, z: 0 }, 3), null)
  })

  it("hides the scan in front of the plane and keeps what is behind it", () => {
    const plane = sectionPlane(origin, lookingBack, 4)
    assert.ok(plane)
    // 2 m in front of a camera at the origin, looking down -Z.
    assert.equal(sectionHides({ x: 0, y: 0, z: -2 }, plane), true)
    // Off to the side, but still in front of the plane.
    assert.equal(sectionHides({ x: 3, y: 1, z: -2 }, plane), true)
    // On the plane itself stays.
    assert.equal(sectionHides({ x: 0, y: 0, z: -4 }, plane), false)
    // Further down the room stays.
    assert.equal(sectionHides({ x: 0, y: 0, z: -6 }, plane), false)
  })

  it("measures depth from wherever the camera stands", () => {
    const camera = { x: 0, y: 1, z: -2 }
    const plane = sectionPlane(camera, lookingBack, 3)
    assert.ok(plane)
    // The plane sits at z = -5. z = -4 is still on the camera side.
    assert.equal(sectionHides({ x: 0, y: 0, z: -4 }, plane), true)
    assert.equal(sectionHides({ x: 0, y: 0, z: -6 }, plane), false)
  })

  it("normalizes a forward that is not a unit vector", () => {
    const plane = sectionPlane(origin, { x: 0, y: 0, z: -4 }, 2)
    assert.ok(plane)
    assert.equal(sectionHides({ x: 0, y: 0, z: -1 }, plane), true)
    assert.equal(sectionHides({ x: 0, y: 0, z: -3 }, plane), false)
  })
})
