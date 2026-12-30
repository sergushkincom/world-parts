"use client"

/**
 * WebGL part of the live world. Imported only on the client (see splat-view.tsx):
 * PlayCanvas needs `window` and a canvas, so it can never render on the server.
 */
import * as React from "react"
import {
  ADDRESS_CLAMP_TO_EDGE,
  Application,
  Asset,
  Color,
  Entity,
  FILLMODE_NONE,
  FILTER_NEAREST,
  PIXELFORMAT_RGBA8,
  RESOLUTION_AUTO,
  Texture,
  Mat4,
  SHADERLANGUAGE_GLSL,
  SHADERLANGUAGE_WGSL,
  Vec2,
  Vec3,
  WORKBUFFER_UPDATE_ONCE,
} from "playcanvas"
import { CameraControls } from "playcanvas/scripts/esm/camera-controls.mjs"
import { STILL_PROJECT_GLSL } from "@/lib/splat-mask"
import { LIVE_FOV_Y } from "@/lib/live-camera"
import { cn } from "@/lib/utils"
import type { CameraView } from "@/lib/minimap"
import type { CameraOrient } from "@/lib/view-cube"
import type { Aabb, LocomotionMode, Stick } from "@/lib/walk"
import { useShortcutLearning } from "@/hooks/use-shortcut-learning"
import { createGestureTracker, trackGesture, type GestureId } from "@/lib/shortcut-learning"
import { attachWalkRig, type WalkRig } from "@/components/world/walk-rig"
import { WalkPad } from "@/components/world/walk-pad"
import { createSurfacePicker, type SurfacePick } from "@/components/world/splat-pick"
import { isMeasureTap } from "@/lib/measure"
import { focusMuteGlsl } from "@/lib/focus-mode"
import {
  SECTION_EDGE_METRES,
  axisSectionPlane,
  sectionHides,
  type SectionCutState,
  type SectionPlane,
  type SectionSpan,
} from "@/lib/section"

export type CameraPose = { position: [number, number, number]; target: [number, number, number] }

export type SplatStatus =
  | { kind: "loading"; progress: number | null }
  | { kind: "ready" }
  | { kind: "error"; message: string }

/**
 * Where a 3D point lands on the canvas, in CSS pixels.
 * `inFront` is false only behind the camera. `visible` is on screen. A point in front but off
 * the screen still has coordinates, so a floor path can run in from the edge.
 */
export type ScreenPoint = { x: number; y: number; visible: boolean; inFront: boolean }
export type Project = (p: [number, number, number]) => ScreenPoint

/**
 * Light up the splats of one object: inside its still-frame mask and within its depth band.
 * `highlight` tints that object and dims the rest. `focus` leaves it in full colour and mutes the rest.
 */
export type Focus = {
  maskId: number
  near: number
  far: number
  color: [number, number, number]
  look: "highlight" | "focus"
}

/**
 * Per-splat colour, written into PlayCanvas's splat work buffer (`setWorkBufferModifier`), re-run only when the
 * focus changes. Each splat is projected into the still with the still's camera; it's part of the object when
 * it lands on the object's colour in the ID mask and sits in the object's depth band (not the wall behind).
 * `uFocusTint.a` picks the look: highlight tints, focus mutes. The mute matches `lib/focus-mode.ts`.
 */
const FOCUS_GLSL = /* glsl */ `
uniform sampler2D uObjectMask;
// Packed in two vec4s: separate float uniforms next to the sampler didn't reach this pass.
uniform vec4 uFocusBand; // mask id, near, far, on
uniform vec4 uFocusTint; // rgb, look (0 highlight, 1 focus)
${STILL_PROJECT_GLSL}
void modifySplatCenter(inout vec3 center) {
}
void modifySplatRotationScale(vec3 originalCenter, vec3 modifiedCenter, inout vec4 rotation, inout vec3 scale) {
}
void modifySplatColor(vec3 center, inout vec4 color) {
  if (uFocusBand.w < 0.5) return;
  float dist = -center.z;
  vec2 stillUv = toStillUv(center);
  float maskId = texture(uObjectMask, clamp(stillUv, 0.0, 1.0)).r * 255.0;
  float inFrame = step(0.0, stillUv.x) * step(0.0, stillUv.y) * step(stillUv.x, 1.0) * step(stillUv.y, 1.0);
  float onObject = inFrame * step(abs(maskId - uFocusBand.x), 0.5) * step(uFocusBand.y, dist) * step(dist, uFocusBand.z);
  if (uFocusTint.a > 0.5) {
    ${focusMuteGlsl()}
    return;
  }
  color.rgb = mix(color.rgb * 0.5, mix(color.rgb, uFocusTint.rgb, 0.6), onObject);
}
`

/**
 * Render-pass clip. Runs every draw, so the plane can move without rebuilding the work buffer.
 * `center` here is the splat's model position. `uSection.w` is 0 when the cut is off.
 * Splats on the hidden side lose their size and their alpha. Splats within `uSectionEdge` metres
 * of the plane, on the side that stays, take a pale cap. That band is `sectionBand` in lib/section.ts.
 */
const SECTION_GLSL = /* glsl */ `
uniform vec4 uSection;
uniform float uSectionOffset;
uniform float uSectionEdge;
void modifySplatCenter(inout vec3 center) {
}
void modifySplatRotationScale(vec3 originalCenter, vec3 modifiedCenter, inout vec4 rotation, inout vec3 scale) {
  if (uSection.w < 0.5) return;
  if (dot(modifiedCenter, uSection.xyz) < uSectionOffset) scale = vec3(0.0);
}
void modifySplatColor(vec3 center, inout vec4 color) {
  if (uSection.w < 0.5) return;
  float side = dot(center, uSection.xyz) - uSectionOffset;
  if (side < 0.0) {
    color.a = 0.0;
    return;
  }
  if (uSectionEdge > 0.0 && side < uSectionEdge) {
    float t = 1.0 - side / uSectionEdge;
    color.rgb = mix(color.rgb, vec3(0.73, 0.83, 0.91), t * 0.92);
  }
}
`

const SECTION_WGSL = /* wgsl */ `
uniform uSection: vec4f;
uniform uSectionOffset: f32;
uniform uSectionEdge: f32;
fn modifySplatCenter(center: ptr<function, vec3f>) {
}
fn modifySplatRotationScale(originalCenter: vec3f, modifiedCenter: vec3f, rotation: ptr<function, vec4f>, scale: ptr<function, vec3f>) {
  if (uniform.uSection.w < 0.5) { return; }
  if (dot(modifiedCenter, uniform.uSection.xyz) < uniform.uSectionOffset) {
    *scale = vec3f(0.0);
  }
}
fn modifySplatColor(center: vec3f, color: ptr<function, vec4f>) {
  if (uniform.uSection.w < 0.5) { return; }
  let side = dot(center, uniform.uSection.xyz) - uniform.uSectionOffset;
  if (side < 0.0) {
    (*color).a = 0.0;
    return;
  }
  if (uniform.uSectionEdge > 0.0 && side < uniform.uSectionEdge) {
    let t = 1.0 - side / uniform.uSectionEdge;
    let cap = vec3f(0.73, 0.83, 0.91);
    *color = vec4f(mix((*color).rgb, cap, t * 0.92), (*color).a);
  }
}
`

export type SplatCanvasHandle = {
  focus: (focus: Focus | null) => void
  /** Hands the still's object ID mask to the tint shader. */
  setObjectMask: (mask: HTMLCanvasElement) => void
  /** Splat centres (x, y, z per splat), once the world is loaded. */
  centers: () => Float32Array | null
  flyTo: (pose: CameraPose) => void
  reset: () => void
  /** Stop an in-flight `flyTo` and leave the camera where it is. */
  hold: () => void
  getPose: () => CameraPose | null
  /**
   * Copy the next drawn frame into a 2D canvas. Reads on postrender, so the
   * live context can leave preserveDrawingBuffer off.
   */
  captureFrame: () => Promise<HTMLCanvasElement | null>
}

type Props = {
  src: string
  home: CameraPose
  /** Euler angles applied to the splat entity. */
  rotation: [number, number, number]
  /** Back-buffer scale. Changing it resizes the canvas and does not reload the splat. */
  pixelRatio?: number
  /**
   * How fast `flyTo` and `reset` settle: the share of the way left after each millisecond (ease-out).
   * 0 jumps at once. Leave unset for the controls' own default.
   */
  focusDamping?: number
  /**
   * `src` is a streamed `lod-meta.json`: show the coarsest level first, then let the engine stream detail up to
   * `splatBudget` splats (0 = no limit). Timings land in `window.__splatTimings`.
   */
  lod?: { splatBudget: number }
  onStatus: (s: SplatStatus) => void
  onFirstInteraction?: () => void
  /** Orbit, or first-person walk. Walk ignores keys unless this canvas is focused. */
  locomotion?: LocomotionMode
  /** Room walls from the minimap calibration, with eye height as the vertical lock. */
  bounds: Aabb
  /** Measure is on: a short press reads a point on the scan. A drag still looks around. */
  measuring?: boolean
  onMeasurePick?: (pick: SurfacePick) => void
  /**
   * Axis and metres of the section plane. 0 metres leaves the scan whole.
   * The plane stays on that axis while the camera moves.
   */
  sectionCut?: SectionCutState
  /** Room extent the plane travels through. X and Z are the walls; Y is a band around the camera. */
  sectionSpan?: SectionSpan
  /**
   * Called every frame after the camera moved, with a projector for 3D points and where the camera stands and
   * looks on the floor. Write to the DOM here, not to state.
   */
  onFrame?: (project: Project, view: CameraView, orient: CameraOrient) => void
  /**
   * False while the file is still loading: the canvas stays transparent so the
   * blueprint underneath can show, then fades the scan in. Defaults to shown.
   */
  revealed?: boolean
}

const v = (p: [number, number, number]) => new Vec3(p[0], p[1], p[2])
const EDITABLE = "input, textarea, select, [contenteditable='true']"

export const SplatCanvas = React.forwardRef<SplatCanvasHandle, Props>(function SplatCanvas(
  {
    src,
    home,
    rotation,
    pixelRatio = 1,
    focusDamping,
    lod,
    onStatus,
    onFirstInteraction,
    onFrame,
    locomotion = "orbit",
    bounds,
    measuring = false,
    onMeasurePick,
    revealed = true,
    sectionCut = { axis: "z", metres: 0 },
    sectionSpan = { minX: -4, maxX: 4, minY: -1.8, maxY: 2.2, minZ: -12, maxZ: 0 },
  },
  ref,
) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null)
  const { noteKey, noteGesture } = useShortcutLearning()
  const noteKeyRef = React.useRef(noteKey)
  const noteGestureRef = React.useRef(noteGesture)
  noteKeyRef.current = noteKey
  noteGestureRef.current = noteGesture
  const controlsRef = React.useRef<CameraControls | null>(null)
  const cameraRef = React.useRef<Entity | null>(null)
  const splatRef = React.useRef<Entity | null>(null)
  const appRef = React.useRef<Application | null>(null)
  const maskRef = React.useRef<Texture | null>(null)
  const statusRef = React.useRef(onStatus)
  statusRef.current = onStatus
  const interactRef = React.useRef(onFirstInteraction)
  interactRef.current = onFirstInteraction
  const homeRef = React.useRef(home)
  const frameRef = React.useRef(onFrame)
  frameRef.current = onFrame
  const ratioRef = React.useRef(pixelRatio)
  ratioRef.current = pixelRatio
  const lodRef = React.useRef(lod)
  const dampingRef = React.useRef(focusDamping)
  dampingRef.current = focusDamping
  const locomotionRef = React.useRef(locomotion)
  locomotionRef.current = locomotion
  const boundsRef = React.useRef(bounds)
  boundsRef.current = bounds
  const rigRef = React.useRef<WalkRig | null>(null)
  const pickApi = React.useRef<ReturnType<typeof createSurfacePicker> | null>(null)
  const captureWaiters = React.useRef<Array<(frame: HTMLCanvasElement | null) => void>>([])
  const measurePickRef = React.useRef(onMeasurePick)
  measurePickRef.current = onMeasurePick
  const sectionCutRef = React.useRef(sectionCut)
  sectionCutRef.current = sectionCut
  const sectionSpanRef = React.useRef(sectionSpan)
  sectionSpanRef.current = sectionSpan
  const sectionPlaneRef = React.useRef<SectionPlane | null>(null)

  React.useImperativeHandle(ref, () => ({
    focus: (focus) => {
      const gsplat = splatRef.current?.gsplat
      if (!gsplat) return
      gsplat.setParameter("uFocusBand", focus ? [focus.maskId, focus.near, focus.far, 1] : [0, 0, 0, 0])
      if (focus) gsplat.setParameter("uFocusTint", [...focus.color, focus.look === "focus" ? 1 : 0])
      gsplat.workBufferUpdate = WORKBUFFER_UPDATE_ONCE
    },
    setObjectMask: (mask) => {
      const gsplat = splatRef.current?.gsplat
      const app = appRef.current
      if (!gsplat || !app) return
      maskRef.current?.destroy()
      const texture = new Texture(app.graphicsDevice, {
        name: "object-mask",
        width: mask.width,
        height: mask.height,
        format: PIXELFORMAT_RGBA8,
        mipmaps: false,
        minFilter: FILTER_NEAREST,
        magFilter: FILTER_NEAREST,
        addressU: ADDRESS_CLAMP_TO_EDGE,
        addressV: ADDRESS_CLAMP_TO_EDGE,
      })
      texture.setSource(mask)
      maskRef.current = texture
      gsplat.setParameter("uObjectMask", texture)
      gsplat.workBufferUpdate = WORKBUFFER_UPDATE_ONCE
    },
    centers: () => {
      // A streamed (octree) resource has no centres; its object stats come precomputed.
      const resource = splatRef.current?.gsplat?.resource as { centers?: Float32Array } | null | undefined
      return resource?.centers ?? null
    },
    flyTo: (pose) => rigRef.current?.flyTo(pose),
    reset: () => rigRef.current?.reset(homeRef.current),
    hold: () => rigRef.current?.hold(),
    getPose: () => {
      const cam = cameraRef.current
      const controls = controlsRef.current
      if (!cam || !controls) return null
      const p = cam.getPosition()
      const f = cam.forward
      const focus = controls.focusPoint
      const fx = focus.x - p.x
      const fy = focus.y - p.y
      const fz = focus.z - p.z
      const along = fx * f.x + fy * f.y + fz * f.z
      const len2 = fx * fx + fy * fy + fz * fz
      // Orbit looks at its focus, so the link keeps the zoom. Walk leaves that point behind.
      const useFocus = len2 > 1e-4 && along * along > 0.98 * 0.98 * len2 && along > 0.15 && along < 40
      const r = (n: number) => Math.round(n * 100) / 100
      return {
        position: [r(p.x), r(p.y), r(p.z)],
        target: useFocus
          ? [r(focus.x), r(focus.y), r(focus.z)]
          : [r(p.x + f.x * 1.5), r(p.y + f.y * 1.5), r(p.z + f.z * 1.5)],
      }
    },
    captureFrame: () =>
      new Promise((resolve) => {
        const canvas = canvasRef.current
        const app = appRef.current
        if (!canvas || !app || canvas.width < 1 || canvas.height < 1) {
          resolve(null)
          return
        }
        let settled = false
        const finish = (frame: HTMLCanvasElement | null) => {
          if (settled) return
          settled = true
          window.clearTimeout(timer)
          resolve(frame)
        }
        const timer = window.setTimeout(() => {
          captureWaiters.current = captureWaiters.current.filter((waiter) => waiter !== finish)
          finish(null)
        }, 8_000)
        captureWaiters.current.push(finish)
      }),
  }))

  React.useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let app: Application
    try {
      app = new Application(canvas, { graphicsDeviceOptions: { antialias: false } })
    } catch {
      statusRef.current({ kind: "error", message: "WebGL is not available in this browser." })
      return
    }
    app.setCanvasFillMode(FILLMODE_NONE)
    app.setCanvasResolution(RESOLUTION_AUTO)
    app.graphicsDevice.maxPixelRatio = ratioRef.current

    const resize = () => app.resizeCanvas(canvas.clientWidth, canvas.clientHeight)
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()

    const camera = new Entity("camera")
    camera.addComponent("camera", { clearColor: new Color(0.09, 0.09, 0.1), fov: LIVE_FOV_Y, nearClip: 0.01, farClip: 100 })
    camera.addComponent("script")
    camera.setPosition(v(homeRef.current.position))
    camera.lookAt(v(homeRef.current.target))
    app.root.addChild(camera)
    cameraRef.current = camera

    const controls = camera.script!.create(CameraControls) as CameraControls
    controls.enableFly = false
    controls.moveSpeed = 1
    controls.moveFastSpeed = 2
    controls.moveSlowSpeed = 0.5
    controls.zoomRange = new Vec2(0.2, 6)
    if (dampingRef.current !== undefined) controls.focusDamping = dampingRef.current
    controls.reset(v(homeRef.current.target), v(homeRef.current.position))
    controlsRef.current = controls

    const surface = createSurfacePicker({
      app,
      camera,
      getSplat: () => splatRef.current,
      hides: (point) => {
        const plane = sectionPlaneRef.current
        return plane ? sectionHides(point, plane) : false
      },
    })
    pickApi.current = surface

    const rig = attachWalkRig({
      app,
      canvas,
      camera,
      controls,
      getBounds: () => boundsRef.current,
      getDamping: () => dampingRef.current,
    })
    rigRef.current = rig
    rig.setMode(locomotionRef.current)

    // Load timings for the .sog vs streamed comparison, from the start of this world's load.
    const t0 = performance.now()
    const timings: Record<string, number> = {}
    const mark = (name: string) => {
      if (timings[name] !== undefined) return
      timings[name] = Math.round(performance.now() - t0)
      ;(window as unknown as { __splatTimings?: object }).__splatTimings = { src, ...timings }
      console.info(`[splat] ${name}: ${timings[name]} ms`, src)
    }
    const lodConfig = lodRef.current
    if (lodConfig) app.scene.gsplat.splatBudget = lodConfig.splatBudget
    let unclamped = false
    // "Ready" is also reported before anything was requested, so a phase only counts once loading was seen.
    let sawLoading = false
    // Fires every frame with whether all the detail the view wants is resident, and how much is still loading.
    app.systems.gsplat?.on("frame:ready", (_camera: unknown, _layer: unknown, ready: boolean, loading: number) => {
      const comp = splatRef.current?.gsplat
      if (!comp) return
      if (loading > 0) sawLoading = true
      if (!lodConfig) {
        if (ready) mark("fullDetail")
        return
      }
      if (!ready || loading > 0 || !sawLoading) return
      if (!unclamped) {
        // The coarse level is on screen: now let the engine stream the detail the camera needs.
        mark("firstView")
        unclamped = true
        sawLoading = false
        comp.lodRangeMin = 0
        comp.lodRangeMax = 1000
      } else {
        mark("fullDetail")
      }
    })

    const asset = new Asset("world", "gsplat", { url: src })
    // One render per frame while the file arrives. A fast link can deliver many chunks in a single frame.
    let loading = true
    let pending: number | null = null
    let progressFrame = 0
    const reportProgress = (received: number, total: number) => {
      if (!loading) return
      pending = total > 0 ? received / total : null
      if (progressFrame) return
      progressFrame = requestAnimationFrame(() => {
        progressFrame = 0
        if (loading) statusRef.current({ kind: "loading", progress: pending })
      })
    }
    asset.on("progress", reportProgress)
    asset.ready(() => {
      loading = false
      if (progressFrame) cancelAnimationFrame(progressFrame)
      const splat = new Entity("splat")
      splat.addComponent("gsplat", { asset, unified: true })
      const octree = (splat.gsplat!.resource as { octree?: { lodLevels?: number } } | null)?.octree
      if (lodConfig && octree?.lodLevels) {
        // Coarsest level only for the fastest first view.
        splat.gsplat!.lodRangeMin = splat.gsplat!.lodRangeMax = octree.lodLevels - 1
      }
      mark(lodConfig ? "manifest" : "downloaded")
      splat.setLocalEulerAngles(rotation[0], rotation[1], rotation[2])
      app.root.addChild(splat)
      splat.gsplat!.setWorkBufferModifier({ glsl: FOCUS_GLSL })
      splat.gsplat!.setParameter("uFocusBand", [0, 0, 0, 0])
      splat.gsplat!.setParameter("uFocusTint", [0, 0, 0, 0])
      splatRef.current = splat
      statusRef.current({ kind: "ready" })
    })
    asset.on("error", (err: unknown) => {
      loading = false
      if (progressFrame) cancelAnimationFrame(progressFrame)
      statusRef.current({ kind: "error", message: typeof err === "string" ? err : "The world could not be loaded." })
    })
    statusRef.current({ kind: "loading", progress: null })
    app.assets.add(asset)
    app.assets.load(asset)

    // The cut is a render-pass plane, not a work-buffer rewrite, so aiming it does not rebuild the splats.
    const gsplatMaterial = app.scene.gsplat.material
    gsplatMaterial.shaderChunksVersion = "2.23"
    gsplatMaterial.getShaderChunks(SHADERLANGUAGE_GLSL).set("gsplatModifyVS", SECTION_GLSL)
    gsplatMaterial.getShaderChunks(SHADERLANGUAGE_WGSL).set("gsplatModifyVS", SECTION_WGSL)
    const sectionUniform = [0, 0, 1, 0]
    gsplatMaterial.setParameter("uSection", sectionUniform)
    gsplatMaterial.setParameter("uSectionOffset", 0)
    gsplatMaterial.setParameter("uSectionEdge", SECTION_EDGE_METRES)
    gsplatMaterial.update()

    const worldToModel = new Mat4()
    const planeNormal = new Vec3()
    const planePoint = new Vec3()
    const localNormal = new Vec3()
    const localPoint = new Vec3()
    let stamp = ""
    let uploadedWithSplat = false
    const uploadSection = (plane: SectionPlane | null) => {
      sectionPlaneRef.current = plane
      const splat = splatRef.current
      if (!plane) {
        sectionUniform[0] = 0
        sectionUniform[1] = 0
        sectionUniform[2] = 1
        sectionUniform[3] = 0
        gsplatMaterial.setParameter("uSectionOffset", 0)
        gsplatMaterial.update()
        return
      }
      planeNormal.set(plane.normal[0], plane.normal[1], plane.normal[2])
      planePoint.copy(planeNormal).mulScalar(plane.offset)
      if (splat) {
        worldToModel.copy(splat.getWorldTransform()).invert()
        worldToModel.transformPoint(planePoint, localPoint)
        worldToModel.transformVector(planeNormal, localNormal)
        if (localNormal.length() > 1e-8) localNormal.normalize()
      } else {
        localPoint.copy(planePoint)
        localNormal.copy(planeNormal)
      }
      sectionUniform[0] = localNormal.x
      sectionUniform[1] = localNormal.y
      sectionUniform[2] = localNormal.z
      sectionUniform[3] = 1
      gsplatMaterial.setParameter("uSectionOffset", localNormal.dot(localPoint))
      gsplatMaterial.update()
    }
    // The plane is axis-aligned and stays in the room. The splat entity arrives later;
    // that only rewrites the same plane into model space. The uniform changes when the
    // cut changes, not every frame.
    const onSection = () => {
      const cut = sectionCutRef.current
      const plane = axisSectionPlane(cut.axis, cut.metres, sectionSpanRef.current)
      const next = plane
        ? `${plane.normal[0]},${plane.normal[1]},${plane.normal[2]},${plane.offset.toFixed(4)}`
        : "off"
      const splat = splatRef.current
      const changed = next !== stamp
      const splatArrived = splat != null && !uploadedWithSplat
      if (!changed && !splatArrived) return
      stamp = next
      uploadedWithSplat = splat != null
      uploadSection(plane)
    }
    app.on("prerender", onSection)

    app.start()
    appRef.current = app

    // Markers ride on the splat: project their anchors once per frame, after the controls moved the camera.
    const world = new Vec3()
    const screen = new Vec3()
    const toPoint = new Vec3()
    const project: Project = (p) => {
      world.set(p[0], p[1], p[2])
      toPoint.sub2(world, camera.getPosition())
      if (toPoint.dot(camera.forward) <= 0.05) return { x: 0, y: 0, visible: false, inFront: false }
      camera.camera!.worldToScreen(world, screen)
      const visible = screen.x >= -40 && screen.y >= -40 && screen.x <= canvas.clientWidth + 40 && screen.y <= canvas.clientHeight + 40
      return { x: screen.x, y: screen.y, visible, inFront: true }
    }
    const view: CameraView = { x: 0, z: 0, fx: 0, fz: -1, hfov: 1 }
    const orient: CameraOrient = { rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0, fx: 0, fy: 0, fz: -1 }
    const onUpdate = () => {
      const fn = frameRef.current
      if (!fn) return
      const p = camera.getPosition()
      const f = camera.forward
      const r = camera.right
      const u = camera.up
      const flat = Math.hypot(f.x, f.z) || 1
      const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight)
      view.x = p.x
      view.z = p.z
      view.fx = f.x / flat
      view.fz = f.z / flat
      view.hfov = 2 * Math.atan(Math.tan(((camera.camera!.fov / 2) * Math.PI) / 180) * aspect)
      orient.rx = r.x
      orient.ry = r.y
      orient.rz = r.z
      orient.ux = u.x
      orient.uy = u.y
      orient.uz = u.z
      orient.fx = f.x
      orient.fy = f.y
      orient.fz = f.z
      fn(project, view, orient)
    }
    app.on("postrender", onUpdate)
    // Copy while the drawing buffer is still this frame. A later read can be blank
    // when preserveDrawingBuffer is off, which is the default and stays off.
    const onCapture = () => {
      const waiters = captureWaiters.current
      if (!waiters.length) return
      captureWaiters.current = []
      let frame: HTMLCanvasElement | null = null
      try {
        const copy = document.createElement("canvas")
        copy.width = canvas.width
        copy.height = canvas.height
        const ctx = copy.getContext("2d", { alpha: false })
        if (ctx) {
          ctx.drawImage(canvas, 0, 0)
          frame = copy
        }
      } catch {
        frame = null
      }
      for (const resolve of waiters) resolve(frame)
    }
    app.on("postrender", onCapture)
    if (process.env.NODE_ENV === "development") (window as unknown as { __pcApp?: Application }).__pcApp = app

    const firstDrag = () => {
      interactRef.current?.()
      canvas.removeEventListener("pointerdown", firstDrag)
    }
    canvas.addEventListener("pointerdown", firstDrag)

    // R resets from anywhere that isn't a field or a menu. Walk's own keys are on the canvas, so they never reach search.
    const typing = () => (document.activeElement as HTMLElement | null)?.closest?.(EDITABLE) != null
    const onKey = (e: KeyboardEvent) => {
      if (typing() || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      if (document.querySelector("[role='menu'], [role='alertdialog'], [role='dialog']")) return
      if (e.key === "r" || e.key === "R") {
        e.preventDefault()
        rig.reset(homeRef.current)
        noteKeyRef.current("reset")
      }
    }
    window.addEventListener("keydown", onKey)

    return () => {
      loading = false
      if (progressFrame) cancelAnimationFrame(progressFrame)
      canvas.removeEventListener("pointerdown", firstDrag)
      window.removeEventListener("keydown", onKey)
      app.off("postrender", onUpdate)
      app.off("postrender", onCapture)
      app.off("prerender", onSection)
      const leftover = captureWaiters.current
      captureWaiters.current = []
      for (const resolve of leftover) resolve(null)
      observer.disconnect()
      rig.destroy()
      rigRef.current = null
      surface.destroy()
      pickApi.current = null
      controlsRef.current = null
      splatRef.current = null
      maskRef.current?.destroy()
      maskRef.current = null
      appRef.current = null
      cameraRef.current = null
      sectionPlaneRef.current = null
      try {
        gsplatMaterial.getShaderChunks(SHADERLANGUAGE_GLSL).delete("gsplatModifyVS")
        gsplatMaterial.getShaderChunks(SHADERLANGUAGE_WGSL).delete("gsplatModifyVS")
        gsplatMaterial.update()
      } finally {
        app.destroy()
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the app is created once per src
  }, [src])

  React.useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const tracker = createGestureTracker()
    const onPointer = (phase: "down" | "move" | "up") => (event: PointerEvent) => {
      const gesture: GestureId | null = trackGesture(tracker, {
        phase,
        pointerId: event.pointerId,
        pointerType: event.pointerType,
        x: event.clientX,
        y: event.clientY,
      })
      if (gesture) noteGestureRef.current(gesture)
    }
    const down = onPointer("down")
    const move = onPointer("move")
    const up = onPointer("up")
    canvas.addEventListener("pointerdown", down)
    canvas.addEventListener("pointermove", move)
    canvas.addEventListener("pointerup", up)
    canvas.addEventListener("pointercancel", up)
    return () => {
      canvas.removeEventListener("pointerdown", down)
      canvas.removeEventListener("pointermove", move)
      canvas.removeEventListener("pointerup", up)
      canvas.removeEventListener("pointercancel", up)
    }
  }, [])

  React.useEffect(() => {
    if (focusDamping !== undefined && controlsRef.current) controlsRef.current.focusDamping = focusDamping
  }, [focusDamping])

  React.useEffect(() => {
    rigRef.current?.setMode(locomotion)
  }, [locomotion])

  // A short press places a point. The camera keeps the drag, so looking around still works.
  React.useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !measuring) return
    pickApi.current?.prepare()
    let down: { id: number; x: number; y: number } | null = null
    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return
      down = { id: event.pointerId, x: event.clientX, y: event.clientY }
    }
    const onUp = (event: PointerEvent) => {
      if (!down || event.pointerId !== down.id) return
      const start = down
      down = null
      if (!isMeasureTap(event.clientX - start.x, event.clientY - start.y)) return
      const rect = canvas.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      const x = event.clientX - rect.left
      const y = event.clientY - rect.top
      const api = pickApi.current
      if (!api) return
      void api.pick(x, y).then((pick) => {
        if (pick.status === "stale") return
        measurePickRef.current?.(pick)
      })
    }
    const onCancel = (event: PointerEvent) => {
      if (down?.id === event.pointerId) down = null
    }
    canvas.addEventListener("pointerdown", onDown)
    canvas.addEventListener("pointerup", onUp)
    canvas.addEventListener("pointercancel", onCancel)
    return () => {
      canvas.removeEventListener("pointerdown", onDown)
      canvas.removeEventListener("pointerup", onUp)
      canvas.removeEventListener("pointercancel", onCancel)
    }
  }, [measuring])

  const onStick = React.useCallback((stick: Stick) => {
    rigRef.current?.setStick(stick)
  }, [])

  React.useEffect(() => {
    const app = appRef.current
    const canvas = canvasRef.current
    if (!app || !canvas) return
    app.graphicsDevice.maxPixelRatio = pixelRatio
    app.resizeCanvas(canvas.clientWidth, canvas.clientHeight)
  }, [pixelRatio])

  return (
    <>
      <canvas
        ref={canvasRef}
        data-locomotion={locomotion}
        data-measuring={measuring ? "on" : "off"}
        aria-hidden={revealed ? undefined : true}
        tabIndex={revealed ? 0 : -1}
        className={cn(
          "splat-reveal absolute inset-0 size-full touch-none outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white",
          revealed ? "opacity-100" : "opacity-0",
          measuring ? "cursor-crosshair" : locomotion === "walk" ? undefined : "cursor-grab active:cursor-grabbing",
        )}
        aria-label={
          measuring
            ? "Measuring. Click two points on the scan. Escape clears. Drag still looks around."
            : locomotion === "walk"
              ? "Live 3D view of the room. Drag to look. When this view is focused, WASD or arrow keys walk at eye height inside the room."
              : "Live 3D view of the room. Drag to look around, scroll or pinch to zoom."
        }
      />
      <WalkPad active={locomotion === "walk" && revealed} onStick={onStick} />
    </>
  )
})
