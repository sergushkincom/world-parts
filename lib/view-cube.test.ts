import assert from "node:assert/strict"
import { describe, it } from "node:test"
import {
  HOME_ORIENT,
  VIEW_CUBE_FACES,
  cubeCssMatrix,
  facePose,
  faceTowardCamera,
} from "./view-cube.ts"
import type { CameraPose } from "./data.ts"

const home: CameraPose = { position: [0, 0, 0], target: [0, 0, -1] }

describe("view cube faces", () => {
  it("lists the six sides drei labels", () => {
    assert.deepEqual([...VIEW_CUBE_FACES], ["right", "left", "top", "bottom", "front", "back"])
  })

  it("shows Front at the door view", () => {
    assert.ok(faceTowardCamera("front", HOME_ORIENT) > 0.9)
    assert.ok(faceTowardCamera("back", HOME_ORIENT) < -0.9)
    assert.equal(
      cubeCssMatrix(HOME_ORIENT),
      "matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)",
    )
  })
})

describe("face pose", () => {
  it("puts Front on the door side of the look-at point", () => {
    const pose = facePose("front", home, "orbit")
    assert.deepEqual(pose.target, home.target)
    assert.ok(pose.position[2] > pose.target[2])
    assert.equal(pose.position[0], home.target[0])
  })

  it("puts Right on +X and keeps the orbit distance", () => {
    const pose = facePose("right", home, "orbit")
    assert.equal(pose.position[0], home.target[0] + 1)
    assert.equal(pose.position[1], home.target[1])
    assert.equal(pose.position[2], home.target[2])
  })

  it("looks down from Top, with a small step off the pole", () => {
    const pose = facePose("top", home, "orbit")
    assert.ok(pose.position[1] > pose.target[1])
    assert.ok(Math.abs(pose.position[2] - pose.target[2]) > 0)
  })

  it("turns Walk in place toward that side", () => {
    const stood: CameraPose = { position: [0.4, 0, -3], target: [0.4, 0, -4] }
    const front = facePose("front", stood, "walk")
    assert.deepEqual(front.position, stood.position)
    assert.ok(front.target[2] < stood.position[2])
    const right = facePose("right", stood, "walk")
    assert.deepEqual(right.position, stood.position)
    assert.ok(right.target[0] < stood.position[0])
    const top = facePose("top", stood, "walk")
    assert.deepEqual(top.position, stood.position)
    assert.ok(top.target[1] < stood.position[1])
  })
})
