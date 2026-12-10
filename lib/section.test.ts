import assert from "node:assert/strict"
import { describe, it } from "node:test"
import {
  SECTION_EDGE_METRES,
  SECTION_MAX_METRES,
  axisSectionPlane,
  clampSectionDepth,
  closedSection,
  clampSectionMetres,
  sectionBand,
  sectionHides,
  sectionOpensFor,
  sectionPlane,
  sectionSpan,
  sectionTravel,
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

const workshop = sectionSpan(
  [
    [-2.8, -12.3],
    [2.8, 0],
  ],
  0,
)

describe("axis section", () => {
  it("measures each axis from the room, and a band around eye height", () => {
    assert.equal(sectionTravel(workshop, "x"), 5.6)
    assert.equal(sectionTravel(workshop, "z"), 12.3)
    assert.equal(sectionTravel(workshop, "y"), 4)
    assert.equal(workshop.minY, -1.8)
    assert.equal(workshop.maxY, 2.2)
  })

  it("treats a bad distance as off, and will not travel past the far wall", () => {
    assert.equal(clampSectionMetres(0, 5), 0)
    assert.equal(clampSectionMetres(Number.NaN, 5), 0)
    assert.equal(clampSectionMetres(9, 5.6), 5.6)
    assert.equal(sectionValueText(0, 5.6), "Off")
    assert.equal(sectionValueText(2.5, 5.6), "2.5 m")
    assert.equal(sectionValueLabel(2.5, 5.6), "2.5 metres")
    assert.equal(axisSectionPlane("z", 0, workshop), null)
  })

  it("hides the side the plane has passed on each axis", () => {
    const x = axisSectionPlane("x", 1, workshop)
    assert.ok(x)
    // Plane at x = 1.8. The positive-X sliver is gone.
    assert.equal(sectionHides({ x: 2.2, y: 0, z: -4 }, x), true)
    assert.equal(sectionHides({ x: 1.8, y: 0, z: -4 }, x), false)
    assert.equal(sectionHides({ x: 0, y: 0, z: -4 }, x), false)

    const y = axisSectionPlane("y", 1.4, workshop)
    assert.ok(y)
    // Plane at y = 0.8. Everything above it is gone.
    assert.equal(sectionHides({ x: 0, y: 1.2, z: -4 }, y), true)
    assert.equal(sectionHides({ x: 0, y: 0.2, z: -4 }, y), false)

    const z = axisSectionPlane("z", 4, workshop)
    assert.ok(z)
    // Plane at z = -4. The door side, toward z = 0, is gone.
    assert.equal(sectionHides({ x: 0, y: 0, z: -2 }, z), true)
    assert.equal(sectionHides({ x: 1, y: 0.4, z: -2 }, z), true)
    assert.equal(sectionHides({ x: 0, y: 0, z: -4 }, z), false)
    assert.equal(sectionHides({ x: 0, y: 0, z: -6 }, z), false)
  })

  it("stops on the far wall when the slider runs out of room", () => {
    const z = axisSectionPlane("z", 100, workshop)
    assert.ok(z)
    assert.equal(sectionHides({ x: 0, y: 0, z: -12 }, z), true)
    assert.equal(sectionHides({ x: 0, y: 0, z: -12.3 }, z), false)
  })

  it("tints a thin cap on the kept side and hides the other", () => {
    const z = axisSectionPlane("z", 4, workshop)
    assert.ok(z)
    assert.equal(sectionBand({ x: 0, y: 0, z: -2 }, z), "hidden")
    assert.equal(sectionBand({ x: 0, y: 0, z: -4 }, z), "cap")
    assert.equal(sectionBand({ x: 0, y: 0, z: -4 - SECTION_EDGE_METRES / 2 }, z), "cap")
    assert.equal(sectionBand({ x: 0, y: 0, z: -4 - SECTION_EDGE_METRES - 0.01 }, z), "kept")
  })
})

describe("section toggle", () => {
  it("opens by itself only for a real cut", () => {
    assert.equal(sectionOpensFor(null), false)
    assert.equal(sectionOpensFor(undefined), false)
    assert.equal(sectionOpensFor({ axis: "z", metres: 0 }), false)
    assert.equal(sectionOpensFor({ axis: "y", metres: Number.NaN }), false)
    assert.equal(sectionOpensFor({ axis: "x", metres: 2.4 }), true)
  })

  it("closing puts the scan back and keeps the axis", () => {
    assert.deepEqual(closedSection({ axis: "y", metres: 1.2 }), { axis: "y", metres: 0 })
  })
})
