import assert from "node:assert/strict"
import { describe, it } from "node:test"
import {
  LENS_MARGIN_PX,
  clampLens,
  defaultLens,
  lensDiameter,
  lensHits,
  lensRadius,
  nudgeLens,
} from "./halftone-lens.ts"

const wide = { width: 1200, height: 800 }
const phone = { width: 375, height: 640 }

describe("halftone lens size", () => {
  it("grows with the short side, then stops", () => {
    assert.equal(lensDiameter(wide), 268)
    assert.ok(lensDiameter(phone) < lensDiameter(wide))
    assert.ok(lensDiameter(phone) >= 148)
  })

  it("is empty when the view has no size", () => {
    assert.equal(lensDiameter({ width: 0, height: 400 }), 0)
  })
})

describe("halftone lens place", () => {
  it("opens left of centre on a wide view", () => {
    const at = defaultLens(wide)
    assert.ok(at.x < wide.width * 0.5)
    assert.equal(at.y, wide.height * 0.48)
  })

  it("centres on a phone", () => {
    const at = defaultLens(phone)
    assert.equal(at.x, phone.width * 0.5)
  })

  it("keeps the rim inside the view", () => {
    const radius = lensRadius(wide)
    const at = clampLens({ x: -40, y: 9000 }, wide)
    assert.equal(at.x, radius + LENS_MARGIN_PX)
    assert.equal(at.y, wide.height - radius - LENS_MARGIN_PX)
  })

  it("nudges and then clamps", () => {
    const start = defaultLens(wide)
    const moved = nudgeLens(start, 24, -12, wide)
    assert.equal(moved.x, start.x + 24)
    assert.equal(moved.y, start.y - 12)
    const stuck = nudgeLens({ x: 0, y: 0 }, -80, -80, wide)
    assert.deepEqual(stuck, clampLens({ x: 0, y: 0 }, wide))
  })
})

describe("halftone lens hit", () => {
  it("hits the glass and misses the room beside it", () => {
    const at = defaultLens(wide)
    assert.equal(lensHits(at, at, wide), true)
    assert.equal(lensHits(at, { x: at.x + lensRadius(wide) + 20, y: at.y }, wide), false)
  })
})
