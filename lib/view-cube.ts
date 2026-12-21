/**
 * Orientation cube for Live 3D.
 *
 * The idea is the ViewCube in `@react-three/drei` GizmoHelper (MIT): a small cube
 * that copies the camera, and a face click that looks at the scan from that side.
 * This file is the math only. The live world is PlayCanvas, so the cube is drawn
 * in CSS and does not use that project's code.
 *
 * Face normals match drei: Right +X, Left −X, Top +Y, Bottom −Y, Front +Z, Back −Z.
 * Home looks down −Z, so Front is the door view.
 */

import type { CameraPose } from "@/lib/data"
import { ORBIT_DISTANCE, PITCH_LIMIT, type LocomotionMode } from "@/lib/walk"

export const VIEW_CUBE_FACES = ["right", "left", "top", "bottom", "front", "back"] as const

export type ViewCubeFace = (typeof VIEW_CUBE_FACES)[number]

export type CameraOrient = {
  rx: number
  ry: number
  rz: number
  ux: number
  uy: number
  uz: number
  fx: number
  fy: number
  fz: number
}

/** Door view: camera looks down −Z, Y up, X right. */
export const HOME_ORIENT: CameraOrient = {
  rx: 1,
  ry: 0,
  rz: 0,
  ux: 0,
  uy: 1,
  uz: 0,
  fx: 0,
  fy: 0,
  fz: -1,
}

export const VIEW_CUBE_FACE_NORMAL: Record<ViewCubeFace, readonly [number, number, number]> = {
  right: [1, 0, 0],
  left: [-1, 0, 0],
  top: [0, 1, 0],
  bottom: [0, -1, 0],
  front: [0, 0, 1],
  back: [0, 0, -1],
}

export const VIEW_CUBE_FACE_LABEL: Record<ViewCubeFace, string> = {
  right: "Right",
  left: "Left",
  top: "Top",
  bottom: "Bottom",
  front: "Front",
  back: "Back",
}

const TOP_NUDGE = 0.02

function clampDistance(distance: number) {
  if (!Number.isFinite(distance) || distance <= 0) return 2.5
  return Math.min(ORBIT_DISTANCE.max, Math.max(ORBIT_DISTANCE.min, distance))
}

function poseDistance(pose: CameraPose) {
  const dx = pose.position[0] - pose.target[0]
  const dy = pose.position[1] - pose.target[1]
  const dz = pose.position[2] - pose.target[2]
  return clampDistance(Math.hypot(dx, dy, dz))
}

/**
 * CSS `matrix3d` that turns a world-aligned cube the way the live camera sees it.
 * The cube sits in a Y-up space; the wrapper flips Y so CSS Y can grow down
 * without mirroring the labels. At home the matrix is identity and Front faces the viewer.
 */
export function cubeCssMatrix(orient: CameraOrient): string {
  const n = (v: number) => (Math.abs(v) < 1e-8 ? 0 : v)
  const { rx, ry, rz, ux, uy, uz, fx, fy, fz } = orient
  return `matrix3d(${n(rx)},${n(ux)},${n(-fx)},0,${n(ry)},${n(uy)},${n(-fy)},0,${n(rz)},${n(uz)},${n(-fz)},0,0,0,0,1)`
}

/** How much a face points at the viewer. Positive means that side is in front. */
export function faceTowardCamera(face: ViewCubeFace, orient: CameraOrient): number {
  const [nx, ny, nz] = VIEW_CUBE_FACE_NORMAL[face]
  // Camera looks along forward, so a face toward the camera opposes that look.
  return -(nx * orient.fx + ny * orient.fy + nz * orient.fz)
}

/**
 * Camera pose that looks at the current target from one side of the scan.
 * Orbit keeps the look-at point and the distance. Walk stays where it stands and turns.
 */
export function facePose(face: ViewCubeFace, pose: CameraPose, locomotion: LocomotionMode): CameraPose {
  const [nx, ny, nz] = VIEW_CUBE_FACE_NORMAL[face]
  if (locomotion === "walk") {
    const [px, py, pz] = pose.position
    const reach = 1.5
    // Straight up or down is past the walk pitch limit, so aim just inside it.
    if (face === "top") {
      const horiz = Math.tan(Math.PI / 2 - PITCH_LIMIT) * reach
      return { position: pose.position, target: [px, py - reach, pz - horiz] }
    }
    if (face === "bottom") {
      const horiz = Math.tan(Math.PI / 2 - PITCH_LIMIT) * reach
      return { position: pose.position, target: [px, py + reach, pz - horiz] }
    }
    return {
      position: pose.position,
      target: [px - nx * reach, py - ny * reach, pz - nz * reach],
    }
  }

  const dist = poseDistance(pose)
  const [tx, ty, tz] = pose.target
  // A camera straight above the target has no stable yaw. A small step toward the door keeps it.
  const nudge = face === "top" || face === "bottom" ? TOP_NUDGE : 0
  return {
    position: [tx + nx * dist, ty + ny * dist, tz + nz * dist + nudge],
    target: pose.target,
  }
}
