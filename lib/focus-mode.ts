import type { CameraPose } from "@/lib/data"

/**
 * Focus in the live scan: the framed object's splats stay as captured, and the rest of the cloud
 * is dimmed and desaturated.
 *
 * Brush frames a chosen camera in one step (`focus_view` in
 * apps/brush-app/src/ui/ui_process.rs, Apache-2.0):
 * https://github.com/ArthurBrussee/brush
 * The flight here eases with the existing camera rig, which jumps when the viewer prefers
 * reduced motion. The mute below is written for this app. Brush's code is not included.
 */

/** How much of the original colour a muted splat keeps. 0 is grey. */
export const FOCUS_SATURATION = 0.05

/** Brightness of a muted splat, after the grey mix. */
export const FOCUS_DIM = 0.34

/** Rec. 709 luma, so a red motor and a green cabinet mute to the same darkness. */
export const FOCUS_LUMA = [0.2126, 0.7152, 0.0722] as const

export type FocusSession = {
  /** The object the camera flew to. Switching objects keeps the original way back. */
  objectId: string
  /** Where the camera stood, and where it looked, before the first flight of this visit. */
  returnPose: CameraPose
}

/**
 * Colour of one splat. `onObject` leaves the captured rgb alone. Everything else loses colour
 * and brightness. The GLSL in the live view uses the same constants.
 */
export function focusSplatRgb(rgb: readonly [number, number, number], onObject: boolean): [number, number, number] {
  if (onObject) return [rgb[0], rgb[1], rgb[2]]
  const luma = FOCUS_LUMA[0] * rgb[0] + FOCUS_LUMA[1] * rgb[1] + FOCUS_LUMA[2] * rgb[2]
  const kept = FOCUS_SATURATION
  return [
    (luma + (rgb[0] - luma) * kept) * FOCUS_DIM,
    (luma + (rgb[1] - luma) * kept) * FOCUS_DIM,
    (luma + (rgb[2] - luma) * kept) * FOCUS_DIM,
  ]
}

/** The mute branch of the work-buffer shader. Numbers come from the constants above. */
export function focusMuteGlsl() {
  const [r, g, b] = FOCUS_LUMA
  return /* glsl */ `float luma = dot(color.rgb, vec3(${r.toFixed(4)}, ${g.toFixed(4)}, ${b.toFixed(4)}));
    vec3 muted = mix(vec3(luma), color.rgb, ${FOCUS_SATURATION.toFixed(2)}) * ${FOCUS_DIM.toFixed(2)};
    color.rgb = mix(muted, color.rgb, onObject);`
}

/**
 * Remember the camera the first time an object is framed. A later object in the same visit
 * does not replace that pose, so Back always leaves the close-up. No current pose means the
 * camera is not up yet: try again next time, and do not invent a way back.
 */
export function beginFocus(session: FocusSession | null, objectId: string, current: CameraPose | null): FocusSession | null {
  if (session) return session.objectId === objectId ? session : { objectId, returnPose: session.returnPose }
  if (!current) return null
  return { objectId, returnPose: current }
}
