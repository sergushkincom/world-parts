/**
 * A PNG of the live scan: the current camera, a small caption, and a download.
 * The WebGL canvas is copied on the frame that just drew, so the live loop can
 * keep preserveDrawingBuffer off.
 */

export const SNAPSHOT_HOST = "world-parts.sergushkin.dev"

export const SNAPSHOT_FLASH_MS = 180

/** Card, framed object, or the only selected row. Same choice Copy view uses. */
export function selectedSnapshotId(
  cardId: string | null,
  framedId: string | null,
  selection: readonly string[],
): string | null {
  return cardId ?? framedId ?? (selection.length === 1 ? selection[0] : null)
}

/** Name on the caption. Equipment keeps its number, the way the object card does. */
export function snapshotObjectCaption(name: string | null | undefined, assetId?: string | null): string | null {
  const label = name?.trim() ?? ""
  if (!label) return null
  const id = assetId?.trim() ?? ""
  return id ? `${label} ${id}` : label
}

export function snapshotFilename(roomId: string, objectCaption: string | null): string {
  const slug = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
  const room = slug(roomId) || "room"
  const object = objectCaption ? slug(objectCaption) : ""
  return object ? `world-parts-${room}-${object}.png` : `world-parts-${room}.png`
}

export type SnapshotCaption = {
  object: string | null
  host: string
}

export function snapshotCaption(objectCaption: string | null): SnapshotCaption {
  const object = objectCaption?.trim() || null
  return { object, host: SNAPSHOT_HOST }
}

export type SnapshotCaptionLayout = {
  pad: number
  objectSize: number
  hostSize: number
  gap: number
  bar: number
  top: number
}

/** Caption sizes follow the image width, with a floor so a small canvas still reads. */
export function snapshotCaptionLayout(width: number, height: number, hasObject: boolean): SnapshotCaptionLayout {
  const pad = Math.max(12, Math.round(width * 0.018))
  const objectSize = Math.max(13, Math.round(width * 0.018))
  const hostSize = Math.max(11, Math.round(width * 0.014))
  const gap = hasObject ? Math.round(objectSize * 0.35) : 0
  const bar = pad * 2 + (hasObject ? objectSize + gap : 0) + hostSize
  return { pad, objectSize, hostSize, gap, bar, top: Math.max(0, height - bar) }
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (maxWidth <= 0) return ""
  if (ctx.measureText(text).width <= maxWidth) return text
  const ellipsis = "…"
  let lo = 0
  let hi = text.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (ctx.measureText(text.slice(0, mid) + ellipsis).width <= maxWidth) lo = mid
    else hi = mid - 1
  }
  return lo > 0 ? `${text.slice(0, lo)}${ellipsis}` : ellipsis
}

/** Draws the caption bar on a 2D copy of the scan. */
export function drawSnapshotCaption(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  objectCaption: string | null,
): void {
  const caption = snapshotCaption(objectCaption)
  const layout = snapshotCaptionLayout(width, height, caption.object != null)
  ctx.save()
  ctx.fillStyle = "rgba(8, 9, 11, 0.72)"
  ctx.fillRect(0, layout.top, width, height - layout.top)
  ctx.textBaseline = "top"
  ctx.textAlign = "left"
  const maxWidth = Math.max(0, width - layout.pad * 2)
  let y = layout.top + layout.pad
  if (caption.object) {
    ctx.font = `600 ${layout.objectSize}px Inter, ui-sans-serif, system-ui, sans-serif`
    ctx.fillStyle = "#e9eaec"
    ctx.fillText(fitText(ctx, caption.object, maxWidth), layout.pad, y)
    y += layout.objectSize + layout.gap
  }
  ctx.font = `500 ${layout.hostSize}px Inter, ui-sans-serif, system-ui, sans-serif`
  ctx.fillStyle = "rgba(233, 234, 236, 0.82)"
  ctx.fillText(caption.host, layout.pad, y)
  ctx.restore()
}

export function pngBlobFromCanvas(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/png")
  })
}

export function downloadPng(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.rel = "noopener"
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
}
