import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { formatRoute, parseRoute } from "@/hooks/use-hash-route"
import { formatCamera, formatCut, formatMeasure, parseCamera, parseCut, parseMeasure, parseMove } from "./view-link.ts"

const pose = {
  position: [0.1, 1.6, -2] as [number, number, number],
  target: [0.1, 1.2, -6.5] as [number, number, number],
}

describe("camera link", () => {
  it("writes position then target, at two decimals", () => {
    assert.equal(formatCamera(pose), "0.10,1.60,-2.00,0.10,1.20,-6.50")
    assert.equal(
      formatCamera({ position: [1.234, -0.004, 8], target: [1.235, 2, 9] }),
      "1.23,0.00,8.00,1.24,2.00,9.00",
    )
  })

  it("reads a pose back, and drops a value that is not a view", () => {
    assert.deepEqual(parseCamera(formatCamera(pose)), {
      position: [0.1, 1.6, -2],
      target: [0.1, 1.2, -6.5],
    })
    assert.equal(parseCamera(null), null)
    assert.equal(parseCamera(""), null)
    assert.equal(parseCamera("0,1,2,3,4"), null)
    assert.equal(parseCamera("a,1,2,3,4,5"), null)
    assert.equal(parseCamera("0,1,2,0,1,2"), null)
    assert.equal(parseCamera("0,1,200,0,1,-1"), null)
    assert.deepEqual(parseCamera(" 0.50, 1.60, -3.00, 0.50, 1.20, -8.00 "), {
      position: [0.5, 1.6, -3],
      target: [0.5, 1.2, -8],
    })
  })

  it("keeps the camera on a room link and drops a bad one", () => {
    const cam = formatCamera(pose)
    const route = parseRoute(`?room=workshop&object=pump&part=IMP-10&q=pump&cam=${cam}`)
    assert.deepEqual(route, {
      level: "room",
      room: "workshop",
      object: "pump",
      part: "IMP-10",
      q: "pump",
      cam,
      move: null,
      cut: null,
      measure: null,
    })
    assert.equal(formatRoute(route), `?room=workshop&object=pump&part=IMP-10&cam=${cam}&q=pump`)

    const broken = parseRoute("?room=workshop&object=pump&cam=nope")
    assert.equal(broken.level, "room")
    if (broken.level === "room") {
      assert.equal(broken.cam, null)
      assert.equal(broken.move, null)
      assert.equal(broken.cut, null)
      assert.equal(broken.measure, null)
    }
    assert.equal(formatRoute(broken).includes("cam"), false)

    assert.equal(parseRoute(`?cam=${cam}`).level, "parts")
  })
})

describe("copied view mode and cut", () => {
  it("names Walk or Orbit, and drops anything else", () => {
    assert.equal(parseMove("walk"), "walk")
    assert.equal(parseMove("Orbit"), "orbit")
    assert.equal(parseMove(" walk "), "walk")
    assert.equal(parseMove(null), null)
    assert.equal(parseMove(""), null)
    assert.equal(parseMove("fly"), null)
  })

  it("writes the axis and the metres, and reads them back", () => {
    assert.equal(formatCut({ axis: "z", metres: 4.2 }), "z,4.20")
    assert.equal(formatCut({ axis: "x", metres: 0 }), "x,0.00")
    assert.equal(formatCut({ axis: "y", metres: -3 }), "y,0.00")
    assert.deepEqual(parseCut("z,4.20"), { axis: "z", metres: 4.2 })
    assert.deepEqual(parseCut(" X, 1.25 "), { axis: "x", metres: 1.25 })
    assert.deepEqual(parseCut("y,0"), { axis: "y", metres: 0 })
    assert.equal(parseCut(null), null)
    assert.equal(parseCut(""), null)
    assert.equal(parseCut("off"), null)
    assert.equal(parseCut("z"), null)
    assert.equal(parseCut("q,1"), null)
    assert.equal(parseCut("z,-1"), null)
    assert.equal(parseCut("z,200"), null)
    assert.equal(parseCut("z,nope"), null)
  })

  it("keeps an older link in Orbit with the scan whole, and round-trips a new one", () => {
    const cam = formatCamera(pose)
    const older = parseRoute(`?room=workshop&object=pump&cam=${cam}`)
    assert.equal(older.level, "room")
    if (older.level !== "room") return
    assert.equal(older.move, null)
    assert.equal(older.cut, null)
    assert.equal(older.measure, null)
    assert.equal(formatRoute(older), `?room=workshop&object=pump&cam=${cam}`)

    const saved = parseRoute(`?room=workshop&cam=${cam}&move=walk&cut=z,4.2`)
    assert.equal(saved.level, "room")
    if (saved.level !== "room") return
    assert.equal(saved.move, "walk")
    assert.equal(saved.cut, "z,4.20")
    assert.equal(formatRoute(saved), `?room=workshop&cam=${cam}&move=walk&cut=z,4.20`)

    const parked = parseRoute(`?room=workshop&move=ORBIT&cut=x,0`)
    assert.equal(parked.level, "room")
    if (parked.level !== "room") return
    assert.equal(parked.move, "orbit")
    assert.equal(parked.cut, "x,0.00")
    assert.equal(formatRoute(parked), "?room=workshop&move=orbit&cut=x,0.00")

    const ignored = parseRoute(`?room=workshop&cam=${cam}&move=fly&cut=nope`)
    assert.equal(ignored.level, "room")
    if (ignored.level !== "room") return
    assert.equal(ignored.move, null)
    assert.equal(ignored.cut, null)
    assert.equal(formatRoute(ignored).includes("move"), false)
    assert.equal(formatRoute(ignored).includes("cut"), false)
  })
})

describe("copied measurement", () => {
  const tape = [
    { x: 0.1, y: 0.02, z: -2 },
    { x: 2.204, y: 0.02, z: -2.006 },
  ] as const

  it("writes both ends at two decimals, and reads them back", () => {
    assert.equal(formatMeasure(tape), "0.10,0.02,-2.00,2.20,0.02,-2.01")
    assert.deepEqual(parseMeasure(formatMeasure(tape)), [
      { x: 0.1, y: 0.02, z: -2 },
      { x: 2.2, y: 0.02, z: -2.01 },
    ])
    assert.deepEqual(parseMeasure(" 0.50, 1.60, -3.00, 0.50, 1.20, -8.00 "), [
      { x: 0.5, y: 1.6, z: -3 },
      { x: 0.5, y: 1.2, z: -8 },
    ])
    assert.equal(parseMeasure(null), null)
    assert.equal(parseMeasure(""), null)
    assert.equal(parseMeasure("0,1,2,3,4"), null)
    assert.equal(parseMeasure("a,1,2,3,4,5"), null)
    assert.equal(parseMeasure("0,1,200,0,1,-1"), null)
  })

  it("keeps the tape on a room link and drops a bad one", () => {
    const cam = formatCamera(pose)
    const measure = formatMeasure(tape)
    const saved = parseRoute(`?room=workshop&cam=${cam}&move=walk&cut=z,4.2&measure=${measure}`)
    assert.equal(saved.level, "room")
    if (saved.level !== "room") return
    assert.equal(saved.measure, "0.10,0.02,-2.00,2.20,0.02,-2.01")
    assert.equal(
      formatRoute(saved),
      `?room=workshop&cam=${cam}&move=walk&cut=z,4.20&measure=0.10,0.02,-2.00,2.20,0.02,-2.01`,
    )

    const older = parseRoute(`?room=workshop&cam=${cam}`)
    assert.equal(older.level, "room")
    if (older.level !== "room") return
    assert.equal(older.measure, null)
    assert.equal(formatRoute(older).includes("measure"), false)

    const broken = parseRoute(`?room=workshop&cam=${cam}&measure=nope`)
    assert.equal(broken.level, "room")
    if (broken.level !== "room") return
    assert.equal(broken.measure, null)
    assert.equal(formatRoute(broken).includes("measure"), false)
  })
})
