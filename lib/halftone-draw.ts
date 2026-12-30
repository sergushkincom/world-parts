/**
 * Draws the current Live 3D frame as a circular halftone print.
 * The shader is in `halftone-shader.ts`. This file owns the WebGL context,
 * the copy of the splat canvas, and a 2D fallback when WebGL is missing.
 */

import { HALFTONE_FRAGMENT, HALFTONE_PRINT, HALFTONE_VERTEX } from "./halftone-shader"

export type HalftoneDraw = {
  paint: (source: HTMLCanvasElement, lens: { x: number; y: number; size: number }, view: { width: number; height: number }) => void
  dispose: () => void
}

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

function captureScale(source: HTMLCanvasElement) {
  const longest = Math.max(source.width, source.height, 1)
  return Math.min(1, 1280 / longest)
}

function copySource(source: HTMLCanvasElement, scratch: HTMLCanvasElement) {
  const scale = captureScale(source)
  const width = Math.max(1, Math.round(source.width * scale))
  const height = Math.max(1, Math.round(source.height * scale))
  if (scratch.width !== width) scratch.width = width
  if (scratch.height !== height) scratch.height = height
  const ctx = scratch.getContext("2d", { alpha: false })
  if (!ctx) return false
  ctx.drawImage(source, 0, 0, width, height)
  return true
}

function paintFallback(
  canvas: HTMLCanvasElement,
  scratch: HTMLCanvasElement,
  lens: { x: number; y: number; size: number },
  view: { width: number; height: number },
) {
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const pixel = Math.max(1, Math.round(lens.size * dpr))
  if (canvas.width !== pixel) canvas.width = pixel
  if (canvas.height !== pixel) canvas.height = pixel
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, pixel, pixel)
  ctx.save()
  ctx.beginPath()
  ctx.arc(pixel / 2, pixel / 2, pixel / 2, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = "#f3f1e8"
  ctx.fillRect(0, 0, pixel, pixel)

  const scaleX = scratch.width / Math.max(1, view.width)
  const scaleY = scratch.height / Math.max(1, view.height)
  const sx = (lens.x - lens.size / 2) * scaleX
  const sy = (lens.y - lens.size / 2) * scaleY
  const sw = lens.size * scaleX
  const sh = lens.size * scaleY
  const sample = document.createElement("canvas")
  const cells = 42
  sample.width = cells
  sample.height = cells
  const sctx = sample.getContext("2d", { willReadFrequently: true })
  if (!sctx) {
    ctx.restore()
    return
  }
  sctx.drawImage(scratch, sx, sy, sw, sh, 0, 0, cells, cells)
  const data = sctx.getImageData(0, 0, cells, cells).data
  const step = pixel / cells
  ctx.fillStyle = "#1c1b19"
  for (let y = 0; y < cells; y++) {
    const odd = y % 2 === 1
    for (let x = 0; x < cells; x++) {
      const i = (y * cells + x) * 4
      const lum = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255
      const r = (1 - lum) * step * 0.52
      if (r < 0.35) continue
      const cx = (x + (odd ? 0.5 : 0) + 0.5) * step
      const cy = (y + 0.5) * step
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
}

export function createHalftoneDraw(canvas: HTMLCanvasElement): HalftoneDraw {
  const scratch = document.createElement("canvas")
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: true,
    preserveDrawingBuffer: false,
  })

  if (!gl) {
    return {
      paint(source, lens, view) {
        if (!copySource(source, scratch)) return
        paintFallback(canvas, scratch, lens, view)
      },
      dispose() {},
    }
  }

  const vs = compile(gl, gl.VERTEX_SHADER, HALFTONE_VERTEX)
  const fs = compile(gl, gl.FRAGMENT_SHADER, HALFTONE_FRAGMENT)
  const program = gl.createProgram()
  if (!vs || !fs || !program) {
    return {
      paint(source, lens, view) {
        if (!copySource(source, scratch)) return
        paintFallback(canvas, scratch, lens, view)
      },
      dispose() {},
    }
  }
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.bindAttribLocation(program, 0, "a_pos")
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    return {
      paint(source, lens, view) {
        if (!copySource(source, scratch)) return
        paintFallback(canvas, scratch, lens, view)
      },
      dispose() {
        gl.deleteProgram(program)
      },
    }
  }

  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)

  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

  const loc = (name: string) => gl.getUniformLocation(program, name)
  const uniforms = {
    colorFront: loc("u_colorFront"),
    colorBack: loc("u_colorBack"),
    radius: loc("u_radius"),
    contrast: loc("u_contrast"),
    image: loc("u_image"),
    aspect: loc("u_imageAspectRatio"),
    size: loc("u_size"),
    grainMixer: loc("u_grainMixer"),
    grainOverlay: loc("u_grainOverlay"),
    grainSize: loc("u_grainSize"),
    grid: loc("u_grid"),
    type: loc("u_type"),
    viewSize: loc("u_viewSize"),
    lensOrigin: loc("u_lensOrigin"),
    lensSize: loc("u_lensSize"),
  }

  return {
    paint(source, lens, view) {
      if (source.width < 2 || source.height < 2) return
      if (!copySource(source, scratch)) return
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const pixel = Math.max(1, Math.round(lens.size * dpr))
      if (canvas.width !== pixel) canvas.width = pixel
      if (canvas.height !== pixel) canvas.height = pixel

      gl.viewport(0, 0, pixel, pixel)
      gl.useProgram(program)
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.enableVertexAttribArray(0)
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scratch)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0)

      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      gl.uniform4fv(uniforms.colorFront, HALFTONE_PRINT.colorFront)
      gl.uniform4fv(uniforms.colorBack, HALFTONE_PRINT.colorBack)
      gl.uniform1f(uniforms.radius, HALFTONE_PRINT.radius)
      gl.uniform1f(uniforms.contrast, HALFTONE_PRINT.contrast)
      gl.uniform1i(uniforms.image, 0)
      gl.uniform1f(uniforms.aspect, view.width / Math.max(1, view.height))
      gl.uniform1f(uniforms.size, HALFTONE_PRINT.size)
      gl.uniform1f(uniforms.grainMixer, reduced ? 0 : HALFTONE_PRINT.grainMixer)
      gl.uniform1f(uniforms.grainOverlay, reduced ? 0.06 : HALFTONE_PRINT.grainOverlay)
      gl.uniform1f(uniforms.grainSize, HALFTONE_PRINT.grainSize)
      gl.uniform1f(uniforms.grid, HALFTONE_PRINT.grid)
      gl.uniform1f(uniforms.type, HALFTONE_PRINT.type)
      gl.uniform2f(uniforms.viewSize, view.width, view.height)
      gl.uniform2f(uniforms.lensOrigin, lens.x - lens.size / 2, lens.y - lens.size / 2)
      gl.uniform1f(uniforms.lensSize, lens.size)

      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },
    dispose() {
      gl.deleteTexture(texture)
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
    },
  }
}
