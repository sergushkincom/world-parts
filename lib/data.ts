/**
 * Single source of mock data for world-parts.
 * The 3D pipeline (SAM3 → lift to splats) is mocked; everything the UI shows comes from here.
 */

export type Point = [x: number, y: number]

export type ObjectStatus = "queued" | "segmenting" | "lifted" | "low_confidence" | "failed"

export type ServerTierId = "mock" | "mobile_sam" | "sam3"

export type GaussianView = "highlight" | "recolor" | "isolate"

export interface WorldObject {
  id: string
  name: string
  concept: string
  colorIndex: number
  splats: number | null
  views: number
  votes: number
  status: ObjectStatus
  failReason?: string
  firstSegmentedAt: string | null
  polygon: Point[] | null
  startedAt?: number
  /** Set on registered equipment. */
  assetId?: string
  kind?: "equipment"
  room?: RoomId
  /** Only the parts cabinet has bins. */
  bins?: string[]
}

export interface ServerTier {
  id: ServerTierId
  label: string
  secondsPerCall: number
  latencyHint: string
  description: string
}

/**
 * Still-frame coordinate space, shared by every room: all stills are 16:9 and polygons are authored in this box,
 * then scaled like object-fit: cover. Each room's image lives in WORLDS.
 */
export const SCENE = {
  width: 2048,
  height: 1152,
} as const

export type CameraPose = { position: [number, number, number]; target: [number, number, number] }

/**
 * One room's picture: the still frame, and for a scanned room the live SpAItial world (SOG).
 * Scanned worlds are SpAItial text-to-world exports, so the still's camera sits at the origin looking −Z in all of
 * them and one calibration (STILL_CAMERA in splat-mask.ts, measured on the workshop) serves every scanned room.
 * The office is an Infinigen still. It has no splat.
 */
export interface RoomWorld {
  still: { src: string; alt: string }
  splat?: {
    src: string
    sizeLabel: string
    /**
     * Streamed level-of-detail version (spike, opt-in with `?splat=lod`): a `lod-meta.json` from
     * `splat-transform`, the coarsest level first. `stats` are the object masks lifted once from the full .sog,
     * because a streamed scene has no splat centres to measure in the browser.
     */
    lod?: { src: string; sizeLabel: string; stats: string }
  }
  /** SpAItial exports are already y-up; kept as a knob for other sources. */
  rotation: [number, number, number]
  home: CameraPose
  /** With the card open, turn the camera right by this many radians (~17°) so the object clears the card. */
  cardTurn: number
  /**
   * Where "Find" flies the camera, per object id. Objects without a pose fly to the centre of their lifted splats.
   * Workshop targets: splat centres inside each object's still-frame polygon, pump and cabinet framed by hand.
   */
  poses: Record<string, CameraPose>
}

/**
 * Streamed level-of-detail splats (splat-transform, SOG v2). In production they live in Vercel Blob
 * (NEXT_PUBLIC_SPLAT_LOD_BASE, the store's public URL); locally they are read from public/splats/.
 */
const LOD_BASE = process.env.NEXT_PUBLIC_SPLAT_LOD_BASE ?? ""
const lod = (room: string) => ({
  src: `${LOD_BASE}/splats/${room}-lod/lod-meta.json`,
  sizeLabel: "1.3 MB first view",
  stats: `${LOD_BASE}/splats/${room}-lod/stats.json`,
})

const HOME: CameraPose = { position: [0, 0, 0], target: [0, 0, -1] }

export const WORLDS: Partial<Record<RoomId, RoomWorld>> = {
  workshop: {
    still: { src: "/scene.jpg", alt: "Still frame of a factory workshop interior" },
    splat: {
      src: process.env.NEXT_PUBLIC_SPLAT_URL ?? "/splats/workshop.sog",
      sizeLabel: "24 MB",
      lod: lod("workshop"),
    },
    rotation: [0, 0, 0],
    home: HOME,
    cardTurn: 0.3,
    poses: {
      "obj-pump": { target: [-0.66, -0.55, -4.56], position: [0.31, -0.37, -2.69] },
      "obj-cabinet": { target: [-0.11, 0.6, -12.71], position: [0.55, 0.37, -5.72] },
      "obj-valve": { target: [2.41, 0.79, -4.58], position: [0.83, 0.53, -2.52] },
      "obj-motor": { target: [1.84, -0.76, -5.3], position: [0.51, -0.32, -2.91] },
      "obj-pallet": { target: [1.91, -1.03, -3.18], position: [0.55, -0.47, -1.75] },
      "obj-extinguisher": { target: [-2.94, 0.73, -5.45], position: [-1.12, 0.5, -3] },
      "obj-hose": { target: [1.53, 0.41, -1.88], position: [0.28, 0.31, -0.96] },
    } as Record<string, CameraPose>,
  },
  storeroom: {
    still: { src: "/rooms/storeroom.jpg", alt: "Still frame of the parts storeroom: shelving on three sides and a rack in the middle" },
    splat: {
      src: "/splats/storeroom.sog",
      sizeLabel: "24 MB",
      lod: lod("storeroom"),
    },
    rotation: [0, 0, 0],
    home: HOME,
    cardTurn: 0.3,
    poses: {},
  },
  production: {
    still: { src: "/rooms/production.jpg", alt: "Still frame of the production hall: two rows of four CNC machines" },
    splat: {
      src: "/splats/production.sog",
      sizeLabel: "24 MB",
      lod: lod("production"),
    },
    rotation: [0, 0, 0],
    home: HOME,
    cardTurn: 0.3,
    poses: {},
  },
  corridor: {
    still: { src: "/rooms/corridor.jpg", alt: "Still frame of the corridor with doors to the rooms on both sides" },
    splat: {
      src: "/splats/corridor.sog",
      sizeLabel: "23 MB",
      lod: lod("corridor"),
    },
    rotation: [0, 0, 0],
    home: HOME,
    cardTurn: 0.3,
    poses: {},
  },
  office: {
    still: {
      src: "/rooms/office.jpg",
      alt: "Still frame of the generated office: desks, chairs, a monitor and storage against the walls",
    },
    rotation: [0, 0, 0],
    home: HOME,
    cardTurn: 0.3,
    poses: {},
  },
}

/** The room's picture. Only rooms with a scene are routed to, so every caller has one. */
export function worldOf(room: RoomId): RoomWorld {
  return WORLDS[room] ?? WORLDS.workshop!
}

export const TIMING = {
  /** UI mock: how long one view takes to segment. */
  segmentMsPerView: 2500,
  /** Batch sweep covers this many views. */
  sweepViews: 16,
  /** Simulated server health check on load. */
  serverCheckMs: 700,
  /** Plant ↔ room zoom-and-fade. */
  roomTransitionMs: 300,
  roomCrossfadeMs: 150,
  roomTransitionEasing: "cubic-bezier(0.2, 0, 0, 1)",
} as const

/** Below this many agreeing views (votes), a lifted object is marked low confidence. */
export const VOTE_THRESHOLD = 4

export const SERVER_TIERS: ServerTier[] = [
  { id: "mock", label: "mock", secondsPerCall: 0.2, latencyHint: "instant", description: "Fake masks, no model" },
  {
    id: "mobile_sam",
    label: "mobile_sam",
    secondsPerCall: 1.5,
    latencyHint: "~1.5 s per call",
    description: "Fast, coarse masks",
  },
  {
    id: "sam3",
    label: "sam3",
    secondsPerCall: 13,
    latencyHint: "~13 s per call",
    description: "Concept prompts, best masks",
  },
]

export const DEFAULT_SERVER_TIER: ServerTierId = "sam3"

/** One palette for every object colour. Index into it with WorldObject.colorIndex. */
export const OBJECT_PALETTE = [
  "#ff6b4a",
  "#ffc53d",
  "#3fd6c3",
  "#a594ff",
  "#ff7ac6",
  "#8fdc5c",
  "#4aa8ff",
  "#ffa04a",
] as const

export const SUGGESTED_CONCEPTS = ["pump", "valve", "motor", "pallet", "cabinet", "hose"] as const

/** Concept chips in a room's segment panel: what is actually in that room. */
export const ROOM_CONCEPTS: Partial<Record<RoomId, readonly string[]>> = {
  workshop: SUGGESTED_CONCEPTS,
  storeroom: ["rack", "quarantine"],
  production: ["cnc machine", "electrical cabinet", "crate", "workbench"],
  corridor: ["extinguisher", "first aid"],
}

/** Inputs that ask for "everything" instead of a concept. SAM3 needs a concept. */
export const UNSUPPORTED_CONCEPTS = [
  "everything",
  "all",
  "*",
  "anything",
  "objects",
  "all objects",
  "segment everything",
  "stuff",
  "things",
]

export const COPY = {
  panelTitle: "SAM3 · lift to 3D",
  conceptLabel: "Find a part or equipment",
  conceptPlaceholder: "Find a part or equipment — name or part number",
  searchHintRoom: "Enter opens a match · no match segments the term in this view.",
  noResults: (q: string) => `No part called '${q}' — try a name or a part number`,
  notScannedNote: "Not scanned yet — scan this room to locate parts in 3D",
  generatedNote: "Generated, not scanned. The still is an Infinigen room. There is no splat.",
  liveGenerated: "This room is a generated still. There is no splat.",
  scanRoomTooltip: "needs a capture",
  backToPlant: "Plant",
  scanForMore: "Scan room for more objects…",
  notEquipment: "Not registered equipment — no parts on file",
  noPartsInUnit: "No parts on file for this unit",
  openInPartsSystem: "Open in parts system ↗",
  conceptLimit: "Needs a concept — 'segment everything' isn't supported.",
  segmentButton: "Segment view",
  storageNote: "Segmented objects are saved in this browser",
  storageBlocked: "Storage is blocked — objects will be lost on reload",
  scenePlaceholder: "Scene still not found — drop scene.jpg into /public",
  emptyTitle: "No objects in this world yet",
  emptyBody: "Type a concept above and press G to segment the current view.",
  gaussianDisabled: "Select an object to apply a Gaussian view.",
} as const

export const GAUSSIAN_VIEWS: { id: GaussianView; label: string; fullLabel: string; key: string; description: string }[] = [
  { id: "highlight", label: "Highlight", fullLabel: "Highlight", key: "1", description: "Outline the selection, keep the rest." },
  {
    id: "recolor",
    label: "Recolor + dim",
    fullLabel: "Recolor + dim rest",
    key: "2",
    description: "Fill the selection, dim everything else.",
  },
  { id: "isolate", label: "Isolate", fullLabel: "Isolate", key: "3", description: "Show only the selected splats." },
]

export const LAYOUT = {
  /** Bottom-sheet snap heights under 900 px, as a fraction of viewport height. */
  /** "half" is sized so a 375 × 667 phone shows the first 3 object rows without scrolling the sheet. */
  sheetSnaps: [0.3, 0.62, 0.86],
  sheetSnapLabels: ["peek", "half", "full"],
  sheetDefaultSnap: 1,
  /** Zoom range used when framing an object in the still. */
  frameMinScale: 1.25,
  frameMaxScale: 2.4,
} as const

export const STORAGE_KEYS = {
  objects: "world-parts.objects.v5",
  selection: "world-parts.selection.v1",
  planHintSeen: "world-parts.plan-hint-seen.v1",
  concepts: "world-parts.concepts.v1",
  /** Room minimap: position, size preset, zoom and collapsed state. */
  minimap: "world-parts.minimap.v1",
  /** Object map in the scene corner: collapsed or not. */
  roomMap: "world-parts.room-map.v1",
  /** First-visit orbit hint, dismissed after the first drag. */
  orbitHintSeen: "world-parts.orbit-hint-seen.v1",
  splatQuality: "world-parts.splat-quality.v1",
  /** Learned keys, seen gestures, and whether tips are muted. Shape version is inside the JSON. */
  shortcutLearning: "world-parts.shortcut-learning.v1",
} as const

/** Grey steel cabinet on the back wall, right of the pegboard; the bench covers its lower right. */
const CABINET_POLYGON: Point[] = [[971, 420], [1072, 418], [1078, 500], [1037, 503], [1040, 598], [974, 598]]

/** Seed world: what a returning user would have after an earlier batch sweep. */
export const SEED_OBJECTS: WorldObject[] = [
  {
    id: "obj-pump",
    name: "pump",
    concept: "pump",
    assetId: "P-104",
    kind: "equipment",
    room: "workshop",
    colorIndex: 0,
    splats: 18_420,
    views: 14,
    votes: 12,
    status: "lifted",
    firstSegmentedAt: "2026-11-04T09:12:00.000Z",
    polygon: [
      [790, 660], [830, 632], [880, 640], [925, 655], [960, 672], [968, 710], [945, 748], [870, 752], [800, 745], [785, 705],
    ],
  },
  {
    id: "obj-valve",
    name: "valve",
    concept: "valve",
    assetId: "V-08",
    kind: "equipment",
    room: "workshop",
    colorIndex: 1,
    splats: 3_960,
    views: 11,
    votes: 9,
    status: "lifted",
    firstSegmentedAt: "2026-11-04T09:14:30.000Z",
    polygon: [[1458, 345], [1520, 335], [1590, 325], [1590, 370], [1572, 440], [1500, 445], [1458, 440], [1455, 395]],
  },
  {
    id: "obj-motor",
    name: "motor",
    concept: "motor",
    assetId: "M-21",
    kind: "equipment",
    room: "workshop",
    colorIndex: 2,
    splats: 9_115,
    views: 9,
    votes: 3,
    status: "low_confidence",
    firstSegmentedAt: "2026-11-04T09:18:10.000Z",
    polygon: [[1330, 600], [1360, 578], [1395, 600], [1440, 640], [1462, 690], [1468, 770], [1380, 787], [1278, 745], [1285, 680]],
  },
  {
    id: "obj-pallet",
    name: "pallet",
    concept: "pallet",
    assetId: "PAL-07",
    kind: "equipment",
    room: "workshop",
    colorIndex: 3,
    splats: 22_780,
    views: 6,
    votes: 2,
    status: "low_confidence",
    firstSegmentedAt: "2026-11-04T09:21:45.000Z",
    polygon: [
      [1488, 660], [1625, 648], [1698, 668], [1695, 700], [1600, 750], [1610, 880], [1890, 925], [1885, 990], [1745, 1045], [1462, 872],
    ],
  },
  {
    id: "obj-cabinet",
    name: "cabinet",
    concept: "cabinet",
    assetId: "CAB-01",
    kind: "equipment",
    room: "workshop",
    bins: ["A1", "A2", "B1", "B2", "B3", "C1"],
    colorIndex: 4,
    splats: 31_400,
    views: 10,
    votes: 8,
    status: "lifted",
    firstSegmentedAt: "2026-11-04T09:23:20.000Z",
    polygon: CABINET_POLYGON,
  },
  {
    id: "obj-extinguisher",
    name: "extinguisher",
    concept: "extinguisher",
    assetId: "FE-03",
    kind: "equipment",
    room: "workshop",
    colorIndex: 5,
    splats: 2_310,
    views: 8,
    votes: 7,
    status: "lifted",
    firstSegmentedAt: "2026-11-04T09:25:05.000Z",
    polygon: [[480, 428], [487, 418], [494, 428], [497, 445], [496, 490], [478, 491], [476, 445]],
  },
  {
    id: "obj-hose",
    name: "hose",
    concept: "hose",
    assetId: "H-12",
    kind: "equipment",
    room: "workshop",
    colorIndex: 6,
    splats: 4_870,
    views: 7,
    votes: 5,
    status: "lifted",
    firstSegmentedAt: "2026-11-04T09:27:40.000Z",
    polygon: [[1600, 330], [1640, 285], [1705, 290], [1760, 252], [1880, 245], [1925, 300], [1915, 430], [1840, 475], [1700, 465], [1600, 452]],
  },
  /* Storeroom: three racks hold the shelf stock that used to be "inventory only". */
  {
    id: "obj-rack-r1",
    name: "rack R1",
    concept: "rack",
    assetId: "R1",
    kind: "equipment",
    room: "storeroom",
    bins: ["S1", "S2", "S3", "S4"],
    colorIndex: 6,
    splats: 38_200,
    views: 12,
    votes: 10,
    status: "lifted",
    firstSegmentedAt: "2026-11-13T12:40:00.000Z",
    polygon: [[144, 247], [467, 320], [680, 460], [683, 747], [507, 853], [240, 1013], [147, 987]],
  },
  {
    id: "obj-rack-r2",
    name: "rack R2",
    concept: "rack",
    assetId: "R2",
    kind: "equipment",
    room: "storeroom",
    bins: ["S1", "S2", "S3", "S4"],
    colorIndex: 1,
    splats: 24_650,
    views: 10,
    votes: 9,
    status: "lifted",
    firstSegmentedAt: "2026-11-13T12:41:10.000Z",
    polygon: [[791, 496], [1213, 496], [1227, 837], [787, 837]],
  },
  {
    id: "obj-rack-r3",
    name: "rack R3",
    concept: "rack",
    assetId: "R3",
    kind: "equipment",
    room: "storeroom",
    bins: ["S1", "S2", "S3", "S4"],
    colorIndex: 4,
    splats: 41_900,
    views: 11,
    votes: 9,
    status: "lifted",
    firstSegmentedAt: "2026-11-13T12:42:30.000Z",
    polygon: [[1313, 433], [1613, 333], [1887, 260], [1887, 960], [1820, 1013], [1573, 880], [1313, 747]],
  },
  {
    id: "obj-quarantine",
    name: "quarantine bins",
    concept: "quarantine",
    assetId: "QB-01",
    kind: "equipment",
    room: "storeroom",
    colorIndex: 0,
    splats: 3_120,
    views: 5,
    votes: 3,
    status: "low_confidence",
    firstSegmentedAt: "2026-11-13T12:43:40.000Z",
    polygon: [[1240, 613], [1313, 613], [1313, 727], [1233, 727]],
  },
  /* Production hall: two lines of four CNC machines, numbered from the door. Line 1 is on the left. */
  {
    id: "obj-cnc-01",
    name: "CNC machine 01",
    concept: "cnc machine",
    assetId: "CNC-01",
    kind: "equipment",
    room: "production",
    colorIndex: 2,
    splats: 29_400,
    views: 9,
    votes: 8,
    status: "lifted",
    firstSegmentedAt: "2026-11-13T12:50:00.000Z",
    polygon: [[80, 587], [333, 573], [520, 773], [513, 1067], [400, 1087], [107, 1073]],
  },
  {
    id: "obj-cnc-02",
    name: "CNC machine 02",
    concept: "cnc machine",
    assetId: "CNC-02",
    kind: "equipment",
    room: "production",
    colorIndex: 3,
    splats: 21_300,
    views: 9,
    votes: 8,
    status: "lifted",
    firstSegmentedAt: "2026-11-13T12:51:00.000Z",
    polygon: [[347, 513], [627, 473], [660, 667], [653, 840], [513, 847], [440, 693]],
  },
  {
    id: "obj-cnc-03",
    name: "CNC machine 03",
    concept: "cnc machine",
    assetId: "CNC-03",
    kind: "equipment",
    room: "production",
    colorIndex: 4,
    splats: 16_800,
    views: 9,
    votes: 8,
    status: "lifted",
    firstSegmentedAt: "2026-11-13T12:52:00.000Z",
    polygon: [[460, 487], [693, 440], [740, 587], [733, 720], [653, 720], [627, 560]],
  },
  {
    id: "obj-cnc-04",
    name: "CNC machine 04",
    concept: "cnc machine",
    assetId: "CNC-04",
    kind: "equipment",
    room: "production",
    colorIndex: 5,
    splats: 12_100,
    views: 5,
    votes: 3,
    status: "low_confidence",
    firstSegmentedAt: "2026-11-13T12:53:00.000Z",
    polygon: [[587, 453], [747, 420], [787, 533], [780, 640], [740, 640], [720, 493]],
  },
  {
    id: "obj-cnc-05",
    name: "CNC machine 05",
    concept: "cnc machine",
    assetId: "CNC-05",
    kind: "equipment",
    room: "production",
    colorIndex: 6,
    splats: 30_100,
    views: 9,
    votes: 8,
    status: "lifted",
    firstSegmentedAt: "2026-11-13T12:54:00.000Z",
    polygon: [[1507, 747], [1693, 547], [1867, 533], [1973, 607], [1940, 1067], [1653, 1073], [1513, 933]],
  },
  {
    id: "obj-cnc-06",
    name: "CNC machine 06",
    concept: "cnc machine",
    assetId: "CNC-06",
    kind: "equipment",
    room: "production",
    colorIndex: 7,
    splats: 21_700,
    views: 9,
    votes: 8,
    status: "lifted",
    firstSegmentedAt: "2026-11-13T12:55:00.000Z",
    polygon: [[1380, 560], [1680, 513], [1720, 600], [1573, 640], [1513, 840], [1380, 827]],
  },
  {
    id: "obj-cnc-07",
    name: "CNC machine 07",
    concept: "cnc machine",
    assetId: "CNC-07",
    kind: "equipment",
    room: "production",
    colorIndex: 0,
    splats: 16_200,
    views: 9,
    votes: 8,
    status: "lifted",
    firstSegmentedAt: "2026-11-13T12:56:00.000Z",
    polygon: [[1293, 493], [1533, 467], [1573, 533], [1400, 600], [1380, 720], [1300, 713]],
  },
  {
    id: "obj-cnc-08",
    name: "CNC machine 08",
    concept: "cnc machine",
    assetId: "CNC-08",
    kind: "equipment",
    room: "production",
    colorIndex: 1,
    splats: 11_900,
    views: 5,
    votes: 3,
    status: "low_confidence",
    firstSegmentedAt: "2026-11-13T12:57:00.000Z",
    polygon: [[1233, 440], [1400, 420], [1440, 467], [1300, 547], [1300, 640], [1240, 633]],
  },
  {
    id: "obj-el-cabinet",
    name: "electrical cabinet",
    concept: "electrical cabinet",
    assetId: "EC-01",
    kind: "equipment",
    room: "production",
    bins: ["A", "B"],
    colorIndex: 5,
    splats: 9_400,
    views: 8,
    votes: 7,
    status: "lifted",
    firstSegmentedAt: "2026-11-13T12:59:00.000Z",
    polygon: [[927, 420], [1077, 420], [1077, 573], [927, 573]],
  },
  {
    id: "obj-crates",
    name: "parts crates",
    concept: "crate",
    assetId: "CR-01",
    kind: "equipment",
    room: "production",
    bins: ["crate 1", "crate 2"],
    colorIndex: 7,
    splats: 7_850,
    views: 6,
    votes: 5,
    status: "lifted",
    firstSegmentedAt: "2026-11-13T12:59:30.000Z",
    polygon: [[793, 460], [896, 460], [896, 573], [793, 573]],
  },
  {
    id: "obj-workbench",
    name: "workbench",
    concept: "workbench",
    assetId: "WB-01",
    kind: "equipment",
    room: "production",
    colorIndex: 3,
    splats: 5_300,
    views: 5,
    votes: 4,
    status: "lifted",
    firstSegmentedAt: "2026-11-13T12:59:50.000Z",
    polygon: [[1087, 517], [1213, 517], [1213, 573], [1087, 573]],
  },
  /* Corridor: safety equipment only. The doors are navigation (DOORS), not objects. */
  {
    id: "obj-extinguisher-c",
    name: "fire extinguisher",
    concept: "extinguisher",
    assetId: "FE-07",
    kind: "equipment",
    room: "corridor",
    colorIndex: 0,
    splats: 1_240,
    views: 6,
    votes: 5,
    status: "lifted",
    firstSegmentedAt: "2026-11-13T13:01:00.000Z",
    polygon: [[740, 573], [763, 573], [763, 651], [740, 651]],
  },
  {
    id: "obj-first-aid",
    name: "first aid box",
    concept: "first aid",
    assetId: "FA-01",
    kind: "equipment",
    room: "corridor",
    colorIndex: 6,
    splats: 1_080,
    views: 6,
    votes: 5,
    status: "lifted",
    firstSegmentedAt: "2026-11-13T13:01:20.000Z",
    polygon: [[731, 493], [767, 493], [767, 567], [731, 567]],
  },
  /* Office: hand-placed on the Infinigen still. No splat counts, because this room was not scanned. */
  {
    id: "obj-office-shelf",
    name: "shelf",
    concept: "shelf",
    assetId: "SH-02",
    kind: "equipment",
    room: "office",
    bins: ["A1", "A2", "B1", "B2"],
    colorIndex: 6,
    splats: null,
    views: 1,
    votes: 1,
    status: "lifted",
    firstSegmentedAt: "2026-12-27T20:08:00.000Z",
    polygon: [[608, 636], [788, 624], [796, 818], [616, 830]],
  },
  {
    id: "obj-office-desk",
    name: "desk",
    concept: "desk",
    assetId: "D-12",
    kind: "equipment",
    room: "office",
    colorIndex: 2,
    splats: null,
    views: 1,
    votes: 1,
    status: "lifted",
    firstSegmentedAt: "2026-12-27T20:08:00.000Z",
    polygon: [[1236, 548], [1416, 540], [1432, 728], [1252, 740]],
  },
  {
    id: "obj-office-cabinet",
    name: "cabinet",
    concept: "cabinet",
    assetId: "CB-03",
    kind: "equipment",
    room: "office",
    bins: ["A", "B", "C"],
    colorIndex: 4,
    splats: null,
    views: 1,
    votes: 1,
    status: "lifted",
    firstSegmentedAt: "2026-12-27T20:08:00.000Z",
    polygon: [[1420, 636], [1788, 624], [1796, 792], [1432, 804]],
  },
]

/**
 * What the mocked SAM3 "finds" for a concept in the current view.
 * Any concept not listed here fails with a "no mask" reason.
 */
type MockDetection = { splats: number; views: number; votes: number; polygon: Point[] }

/** Only the workshop has extra detections; in other rooms an unknown concept gets "no mask". */
export const MOCK_DETECTIONS: Partial<Record<RoomId, Record<string, MockDetection>>> = {
  workshop: {
  cabinet: {
    splats: 31_400,
    views: 10,
    votes: 8,
    polygon: CABINET_POLYGON,
  },
  hose: {
    splats: 4_870,
    views: 7,
    votes: 5,
    polygon: [[1580, 330], [1640, 285], [1705, 290], [1760, 252], [1880, 245], [1925, 300], [1915, 430], [1840, 475], [1700, 465], [1580, 450]],
  },
  drum: { splats: 7_230, views: 5, votes: 3, polygon: [[1510, 672], [1651, 666], [1664, 896], [1517, 902]] },
  ladder: { splats: 5_120, views: 9, votes: 8, polygon: [[1331, 230], [1395, 224], [1453, 666], [1389, 672]] },
  workbench: { splats: 26_900, views: 12, votes: 11, polygon: [[717, 666], [1024, 646], [1043, 717], [736, 740]] },
  },
}

export const MOCK_NO_MASK_REASON = (concept: string) => `No mask above threshold for "${concept}" in this view`

/* ------------------------------------------------------------------ */
/* Plant overview (Level 1): floor plan, rooms, parts, inventory.     */
/* ------------------------------------------------------------------ */

export type RoomId = "production" | "workshop" | "storeroom" | "office" | "loading" | "corridor"

export interface Room {
  id: RoomId
  name: string
  scanned: boolean
  /** Infinigen still, not a SpAItial scan. The plan can open it. Scan rooms cannot. */
  generated?: boolean
  /** Zone outline in floor-plan pixel space (PLAN.width × PLAN.height). */
  polygon: Point[]
  /** Where the label and search pin sit, in plan space. */
  anchor: Point
}

export const PLAN = {
  imageSrc: "/floor-plan.png",
  width: 1672,
  height: 941,
  maxWidth: 1760,
  /** Furthest zoom-in, relative to the fit-the-whole-plan scale. */
  maxZoom: 5,
  minimapWidth: 180,
  alt: "Floor plan of the plant: production hall, workshop, storeroom, office and loading bay",
} as const

/**
 * The live world on the floor plan. Two measured points per scanned room: world (x, z) ↔ plan px.
 * Measured from the splats: side walls at x ≈ ±2.8, back wall at z ≈ −12.3, the camera stands in the door (z = 0).
 * The world was generated from a photo and the plan drawn separately, so the room is longer and narrower
 * in the world than on the plan: x and z get their own scale for positions. The view cone keeps its true angle.
 */
/** Which way the still's camera looks on the plan (world −Z). Rooms are entered from the corridor. */
export type Facing = "north" | "south" | "east" | "west"

export const PLAN_CALIBRATION: Partial<Record<RoomId, { world: [Point, Point]; plan: [Point, Point]; facing?: Facing }>> = {
  workshop: {
    world: [[-2.8, -12.3], [2.8, 0]],
    plan: [[872, 145], [1198, 410]],
  },
  // Walls measured from the splats: x ≈ ±3.5, back wall z ≈ −12.3. Door in the south wall, looking north.
  storeroom: {
    world: [[-3.5, -12.3], [3.5, 0]],
    plan: [[1237, 145], [1623, 415]],
  },
  // Walls at x ≈ ±7.5, far wall z ≈ −20.2. Door in the east wall, looking west: world +x is north.
  production: {
    world: [[-7.5, -20.2], [7.5, 0]],
    plan: [[52, 748], [833, 147]],
    facing: "west",
  },
  // Walls at x ≈ ±2, the outside door at z ≈ −21. Camera at the west end, looking east: world +x is south.
  corridor: {
    world: [[-2, -21], [2, 0]],
    plan: [[1625, 440], [868, 530]],
    facing: "east",
  },
  // Office shell from Infinigen: about 5.4 m by 4.6 m. Door on the corridor, looking south.
  office: {
    world: [[-2.7, -4.6], [2.7, 0]],
    plan: [[860, 760], [1175, 545]],
    facing: "south",
  },
}

/** Where to stand in the live world. Order is the walk order: the dashed path on the minimap follows it. */
export const VIEWPOINTS: Partial<Record<RoomId, { id: string; label: string; pose: CameraPose }[]>> = {
  workshop: [
    { id: "entrance", label: "Entrance", pose: { position: [0, 0, 0], target: [0, 0, -1] } },
    { id: "aisle", label: "Centre aisle", pose: { position: [0, 0, -5], target: [0, -0.1, -6.5] } },
    { id: "cabinet", label: "By the cabinet", pose: { position: [-2, 0.2, -7.9], target: [-0.11, 0.5, -12.4] } },
  ],
  storeroom: [
    { id: "entrance", label: "Entrance", pose: { position: [0, 0, 0], target: [0, 0, -1] } },
    { id: "aisle", label: "By rack R2", pose: { position: [0, 0, -5.5], target: [0, -0.2, -7.5] } },
  ],
  production: [
    { id: "entrance", label: "Entrance", pose: { position: [0, 0, 0], target: [0, 0, -1] } },
    { id: "aisle", label: "Centre aisle", pose: { position: [0, 0, -8], target: [0, -0.1, -10] } },
    { id: "far", label: "By the cabinets", pose: { position: [0, 0, -15], target: [0, 0, -19] } },
  ],
  corridor: [
    { id: "west", label: "West end", pose: { position: [0, 0, 0], target: [0, 0, -1] } },
    { id: "middle", label: "Middle", pose: { position: [0, 0, -9], target: [0, 0, -11] } },
    { id: "east", label: "By the outside door", pose: { position: [0, 0, -16], target: [0, 0, -20] } },
  ],
}

export const ROOMS: Room[] = [
  {
    id: "production",
    name: "Production hall",
    scanned: true,
    polygon: [[40, 135], [845, 135], [845, 760], [40, 760]],
    anchor: [442, 447],
  },
  {
    id: "workshop",
    name: "Workshop",
    scanned: true,
    polygon: [[860, 135], [1210, 135], [1210, 425], [860, 425]],
    anchor: [1035, 330],
  },
  {
    id: "storeroom",
    name: "Storeroom",
    scanned: true,
    polygon: [[1225, 135], [1635, 135], [1635, 425], [1225, 425]],
    anchor: [1430, 345],
  },
  {
    id: "office",
    name: "Office",
    scanned: false,
    generated: true,
    polygon: [[860, 545], [1175, 545], [1175, 760], [860, 760]],
    anchor: [1017, 590],
  },
  {
    id: "loading",
    name: "Loading bay",
    scanned: false,
    polygon: [[1190, 545], [1635, 545], [1635, 760], [1535, 760], [1535, 815], [1380, 815], [1380, 760], [1190, 760]],
    anchor: [1300, 600],
  },
  {
    id: "corridor",
    name: "Corridor",
    scanned: true,
    polygon: [[860, 432], [1635, 432], [1635, 538], [860, 538]],
    anchor: [1248, 485],
  },
]

/** Rooms with a SpAItial capture. Scan rooms and Live 3D stay on these. */
export const isScanned = (room: RoomId) => ROOMS.some((r) => r.id === room && r.scanned)

/** Rooms the plan and search can open: a scan, or the generated office still. */
export const hasScene = (room: RoomId) => ROOMS.some((r) => r.id === room && (r.scanned || r.generated))

export function roomStatus(room: Room): "scanned" | "generated" | "not scanned" {
  if (room.scanned) return "scanned"
  if (room.generated) return "generated"
  return "not scanned"
}

/**
 * How the rooms connect. Every room opens onto the corridor; the corridor's doors are drawn on its still
 * (polygon, still-frame space). A room's own door is behind its camera, so it has no polygon: the room
 * chrome shows it as a button. The office is generated. The loading bay has no capture yet.
 */
export type Door = { to: RoomId; label: string; polygon?: Point[] }

export const DOORS: Partial<Record<RoomId, Door[]>> = {
  corridor: [
    { to: "workshop", label: "Workshop", polygon: [[396, 264], [540, 327], [549, 880], [420, 947]] },
    { to: "storeroom", label: "Storeroom", polygon: [[800, 440], [851, 440], [851, 607], [800, 627]] },
    { to: "office", label: "Office", polygon: [[1467, 253], [1653, 253], [1640, 947], [1467, 853]] },
    { to: "loading", label: "Loading bay", polygon: [[1157, 427], [1176, 427], [1173, 647], [1157, 640]] },
    { to: "production", label: "Production hall" },
  ],
  workshop: [{ to: "corridor", label: "Corridor" }],
  storeroom: [{ to: "corridor", label: "Corridor" }],
  production: [{ to: "corridor", label: "Corridor" }],
  office: [{ to: "corridor", label: "Corridor" }],
}

/* ------------------------------------------------------------------ */
/* Equipment (level 1) and parts (level 2).                            */
/* ------------------------------------------------------------------ */

/** A segmented object that is registered equipment. Looked up by concept so saved worlds still resolve. */
export interface Equipment {
  assetId: string
  kind: "equipment"
  concept: string
  name: string
  room: RoomId
  /** Only the parts store inside a room has bins. */
  bins?: string[]
}

/**
 * How two parts relate, in Resourcly's terms: the same item under another number,
 * a different item that does the same job, or only related (don't swap blindly).
 */
export type MatchType = "exact_duplicate" | "functional_substitute" | "related"

export const MATCH_LABEL: Record<MatchType, string> = {
  exact_duplicate: "exact duplicate",
  functional_substitute: "functional substitute",
  related: "related",
}

export interface SimilarPart {
  partNo: string
  match: MatchType
  reason: string
}

/** One name the same part carries in another system. Several of these make one harmonized record. */
export interface PartAlias {
  source: "ERP" | "Datasheet" | "Invoice" | "Supplier catalogue"
  value: string
}

/** Where spares sit. A bin lives in equipment, so its room comes from that equipment. */
export type BinLocation = { assetId: string; bin: string; qty: number }
export type RackLocation = { room: RoomId; rack: string; shelf: number; qty: number }
export type SpotLocation = { room: RoomId; location: string; qty: number }
export type StoredLocation = BinLocation | RackLocation | SpotLocation

export interface Part {
  partNo: string
  name: string
  description: string
  /** Units on hand: always the sum of storedIn qty. */
  stock: number
  unitPrice: number
  supplier: string
  /** ISO date of the last stock count. */
  lastCounted: string
  /** ISO date; set when the part hasn't moved in a long time. */
  idleSince: string | null
  similar: SimilarPart[]
  /** Names the part has in other systems (mock), merged into this record. */
  aliases: PartAlias[]
  /** Asset IDs of the equipment this part is fitted in. */
  installedIn: string[]
  storedIn: StoredLocation[]
}

export const CURRENCY = { code: "EUR", locale: "en-GB" } as const

export const INVENTORY = {
  /** Date the stock figures were taken; idle ages are counted from here. */
  asOf: "2026-11-06",
  /** At or below this stock a part is "low". */
  lowStockMax: 2,
  /** Idle at least this many months counts for the Idle filter. */
  idleMonths: 12,
} as const

/** The seven segmented seed objects, as registered assets. */
export const EQUIPMENT: Equipment[] = SEED_OBJECTS.flatMap((o) =>
  o.kind === "equipment" && o.assetId && o.room
    ? [{ assetId: o.assetId, kind: o.kind, concept: o.concept, name: o.name, room: o.room, bins: o.bins }]
    : [],
)

const PART_RECORDS: Omit<Part, "stock">[] = [
  {
    partNo: "BRG-6205-2RS",
    name: "Bearing 6205-2RS",
    description: "Deep-groove ball bearing, 25 × 52 × 15 mm, rubber sealed both sides",
    unitPrice: 8.4,
    supplier: "Supplier A",
    lastCounted: "2026-10-14",
    idleSince: null,
    similar: [{ partNo: "BRG-6305", match: "related", reason: "same bore, but 62 mm outside: won't fit the same housing" }],
    aliases: [
      { source: "ERP", value: "BEARING 6205 2RS" },
      { source: "Datasheet", value: "Deep groove ball bearing 25×52×15, 2RS" },
      { source: "Invoice", value: "Rillenkugellager 6205-2RS" },
    ],
    installedIn: ["P-104", "M-21"],
    storedIn: [
      { assetId: "CAB-01", bin: "B3", qty: 2 },
      { assetId: "R2", bin: "S3", qty: 6 },
    ],
  },
  {
    partNo: "BRG-6305",
    name: "Bearing 6305",
    description: "Deep-groove ball bearing, 25 × 62 × 17 mm, metal shields",
    unitPrice: 12.9,
    supplier: "Supplier A",
    lastCounted: "2026-10-14",
    idleSince: null,
    similar: [{ partNo: "BRG-6205-2RS", match: "related", reason: "same bore, but 52 mm outside: won't fit the same housing" }],
    aliases: [],
    installedIn: ["M-21"],
    storedIn: [{ assetId: "R2", bin: "S3", qty: 1 }],
  },
  {
    partNo: "SEL-25",
    name: "Mechanical seal 25 mm",
    description: "Single-spring shaft seal, carbon / ceramic faces, NBR elastomers",
    unitPrice: 46,
    supplier: "Supplier B",
    lastCounted: "2026-10-14",
    idleSince: null,
    similar: [{ partNo: "GSK-SET", match: "related", reason: "static seals for the same pump casing" }],
    aliases: [],
    installedIn: ["P-104"],
    storedIn: [{ assetId: "CAB-01", bin: "B1", qty: 1 }],
  },
  {
    partNo: "IMP-160",
    name: "Impeller Ø160",
    description: "Closed bronze impeller, 160 mm, keyed 25 mm shaft",
    unitPrice: 214,
    supplier: "Supplier B",
    lastCounted: "2026-09-30",
    idleSince: null,
    similar: [
      {
        partNo: "IMP-160-SS",
        match: "functional_substitute",
        reason: "same 160 mm diameter and keyed 25 mm bore; stainless instead of bronze",
      },
    ],
    aliases: [
      { source: "ERP", value: "IMPELLER D160 BRZ" },
      { source: "Datasheet", value: "Laufrad Ø160, Bronze, Nabe 25 mm" },
    ],
    installedIn: ["P-104"],
    storedIn: [],
  },
  {
    partNo: "IMP-160-SS",
    name: "Impeller Ø160, stainless",
    description: "Closed stainless-steel impeller, 160 mm, keyed 25 mm shaft",
    unitPrice: 268,
    supplier: "Supplier D",
    lastCounted: "2026-10-14",
    // Bought for another pump line and never used: the reuse case.
    idleSince: "2025-10-01",
    similar: [
      {
        partNo: "IMP-160",
        match: "functional_substitute",
        reason: "same 160 mm diameter and keyed 25 mm bore; bronze instead of stainless",
      },
    ],
    aliases: [
      { source: "ERP", value: "LAUFRAD 160 VA" },
      { source: "Supplier catalogue", value: "Impeller closed 160/25 1.4408" },
    ],
    installedIn: [],
    storedIn: [{ assetId: "CAB-01", bin: "C1", qty: 1 }],
  },
  {
    partNo: "VBL-A42",
    name: "V-belt A-42",
    description: "Classical wrapped V-belt, section A, 1067 mm inside length",
    unitPrice: 9.6,
    supplier: "Supplier C",
    lastCounted: "2026-10-14",
    idleSince: null,
    similar: [],
    aliases: [],
    installedIn: ["M-21"],
    storedIn: [
      { assetId: "CAB-01", bin: "C1", qty: 4 },
      { assetId: "R1", bin: "S2", qty: 8 },
    ],
  },
  {
    partNo: "HFL-10",
    name: "Hydraulic filter 10 µm",
    description: "Spin-on return-line filter, 10 µm glass fibre, 1″ BSP",
    unitPrice: 31.5,
    supplier: "Supplier C",
    lastCounted: "2026-10-02",
    idleSince: null,
    similar: [],
    aliases: [],
    installedIn: ["CNC-05", "CNC-06", "CNC-07", "CNC-08"],
    storedIn: [
      { assetId: "R3", bin: "S1", qty: 3 },
      { assetId: "CR-01", bin: "crate 2", qty: 1 },
    ],
  },
  {
    partNo: "CTR-25A",
    name: "Contactor 25 A",
    description: "3-pole AC-3 contactor, 24 V DC coil, DIN rail",
    unitPrice: 38,
    supplier: "Supplier A",
    lastCounted: "2026-10-14",
    idleSince: null,
    similar: [],
    aliases: [],
    installedIn: ["EC-01"],
    storedIn: [
      { assetId: "CAB-01", bin: "A2", qty: 3 },
      { assetId: "EC-01", bin: "A", qty: 1 },
    ],
  },
  {
    partNo: "FUS-32A",
    name: "Fuse 32 A (10 pcs)",
    description: "gG cartridge fuses 10 × 38 mm, pack of 10",
    unitPrice: 17.5,
    supplier: "Supplier A",
    lastCounted: "2026-10-14",
    idleSince: "2025-08-04",
    similar: [],
    aliases: [],
    installedIn: [],
    storedIn: [{ assetId: "CAB-01", bin: "A1", qty: 2 }],
  },
  {
    partNo: "HCL-40-60",
    name: "Hose clamp 40–60 mm",
    description: "Worm-drive clamp, stainless W4, 9 mm band",
    unitPrice: 1.2,
    supplier: "Supplier C",
    lastCounted: "2026-10-14",
    idleSince: null,
    similar: [],
    aliases: [],
    installedIn: ["H-12"],
    storedIn: [{ assetId: "CAB-01", bin: "B2", qty: 12 }],
  },
  {
    partNo: "BVL-1-BR",
    name: "Ball valve 1″ brass",
    description: "Full-bore brass ball valve, 1″ BSP female, lever handle, PN25",
    unitPrice: 24,
    supplier: "Supplier B",
    lastCounted: "2026-10-14",
    idleSince: null,
    similar: [],
    aliases: [],
    installedIn: ["V-08"],
    storedIn: [{ assetId: "R2", bin: "S1", qty: 2 }],
  },
  {
    partNo: "GSK-SET",
    name: "Gasket set",
    description: "Flange and casing gaskets, aramid fibre, DN25–DN40",
    unitPrice: 19,
    supplier: "Supplier B",
    lastCounted: "2026-10-14",
    idleSince: "2025-09-01",
    similar: [{ partNo: "SEL-25", match: "related", reason: "dynamic shaft seal for the same pump" }],
    aliases: [],
    installedIn: ["P-104", "V-08"],
    storedIn: [
      { assetId: "CAB-01", bin: "B1", qty: 2 },
      { assetId: "R1", bin: "S4", qty: 3 },
    ],
  },
  {
    partNo: "XPZ-1000",
    name: "Spindle belt XPZ 1000",
    description: "Narrow V-belt, section XPZ, 1000 mm pitch length, cogged",
    unitPrice: 14.2,
    supplier: "Supplier C",
    lastCounted: "2026-11-06",
    idleSince: null,
    similar: [],
    aliases: [{ source: "ERP", value: "KEILRIEMEN XPZ1000" }],
    installedIn: ["CNC-01", "CNC-02", "CNC-03", "CNC-04", "CNC-05", "CNC-06", "CNC-07", "CNC-08"],
    storedIn: [{ assetId: "R3", bin: "S2", qty: 4 }],
  },
  {
    partNo: "CLP-025",
    name: "Coolant pump 0.25 kW",
    description: "Immersion coolant pump, 0.25 kW, 230/400 V, 120 mm immersion depth",
    unitPrice: 189,
    supplier: "Supplier D",
    lastCounted: "2026-11-06",
    idleSince: null,
    similar: [],
    aliases: [],
    installedIn: ["CNC-01", "CNC-02", "CNC-03", "CNC-04"],
    storedIn: [{ assetId: "R1", bin: "S3", qty: 1 }],
  },
  {
    partNo: "GRS-400",
    name: "Grease cartridge 400 g",
    description: "Lithium-complex bearing grease, NLGI 2, lever-gun cartridge",
    unitPrice: 6.8,
    supplier: "Supplier C",
    lastCounted: "2026-10-14",
    idleSince: null,
    similar: [],
    aliases: [],
    installedIn: [],
    storedIn: [
      { assetId: "CAB-01", bin: "C1", qty: 6 },
      { room: "loading", location: "inbound pallet, door 2", qty: 12 },
    ],
  },
  {
    partNo: "LBL-40",
    name: "Label roll 40 mm",
    description: "Thermal label roll, 40 mm wide, 25 mm core, for the office printer",
    unitPrice: 9.5,
    supplier: "Supplier A",
    lastCounted: "2026-11-06",
    idleSince: null,
    similar: [],
    aliases: [],
    installedIn: [],
    storedIn: [{ assetId: "CB-03", bin: "A", qty: 3 }],
  },
]

export const PARTS: Part[] = PART_RECORDS.map((p) => ({
  ...p,
  stock: p.storedIn.reduce((sum, l) => sum + l.qty, 0),
}))

export const PLANT_STATS = {
  roomsScanned: ROOMS.filter((r) => r.scanned).length,
  roomsGenerated: ROOMS.filter((r) => r.generated).length,
  roomsTotal: ROOMS.length,
  partRecords: PARTS.length,
  unitsInStock: PARTS.reduce((sum, p) => sum + p.stock, 0),
} as const

/** The one way part totals are worded: records, then units across all locations. */
export const PARTS_SUMMARY = `${PLANT_STATS.partRecords} parts · ${PLANT_STATS.unitsInStock} units`

/** Minimum characters before the search runs. */
export const SEARCH_MIN_CHARS = 2
