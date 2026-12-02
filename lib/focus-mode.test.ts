import assert from "node:assert/strict"
import { describe, it } from "node:test"
import type { CameraPose } from "@/lib/data"
import { FOCUS_DIM, FOCUS_SATURATION, beginFocus, focusMuteGlsl, focusSplatRgb } from "./focus-mode.ts"

const door: CameraPose = { position: [0, 1.6, 0], target: [0, 1.2, -6] }
const pump: CameraPose = { position: [1, 1.4, -4], target: [1.2, 1, -6] }

describe("focus splat colour", () => {
  it("leaves the framed object in its captured colour", () => {
    assert.deepEqual(focusSplatRgb([0.8, 0.2, 0.1], true), [0.8, 0.2, 0.1])
  })

  it("dims and desaturates every other splat", () => {
    const muted = focusSplatRgb([1, 0, 0], false)
    const spread = Math.max(...muted) - Math.min(...muted)
    assert.ok(muted.every((channel) => channel < FOCUS_DIM))
    assert.ok(spread < 0.2)
    assert.ok(muted[0] > muted[1])
  })

  it("only darkens a splat that was already grey", () => {
    const muted = focusSplatRgb([0.5, 0.5, 0.5], false)
    assert.ok(Math.abs(muted[0] - 0.5 * FOCUS_DIM) < 1e-6)
    assert.ok(Math.abs(muted[0] - muted[1]) < 1e-6)
    assert.ok(Math.abs(muted[1] - muted[2]) < 1e-6)
  })

  it("writes the same constants into the shader", () => {
    const glsl = focusMuteGlsl()
    assert.match(glsl, new RegExp(FOCUS_SATURATION.toFixed(2)))
    assert.match(glsl, new RegExp(FOCUS_DIM.toFixed(2)))
    assert.match(glsl, /0\.2126, 0\.7152, 0\.0722/)
  })
})

describe("focus session", () => {
  it("remembers the camera before the first framed object", () => {
    const session = beginFocus(null, "obj-pump", door)
    assert.deepEqual(session, { objectId: "obj-pump", returnPose: door })
  })

  it("waits when the camera is not up yet", () => {
    assert.equal(beginFocus(null, "obj-pump", null), null)
  })

  it("keeps the original way back when the framed object changes", () => {
    const first = beginFocus(null, "obj-pump", door)
    const next = beginFocus(first, "obj-motor", pump)
    assert.equal(next?.objectId, "obj-motor")
    assert.equal(next?.returnPose, door)
  })

  it("returns the same session while the same object stays framed", () => {
    const first = beginFocus(null, "obj-pump", door)
    assert.equal(beginFocus(first, "obj-pump", pump), first)
  })
})
