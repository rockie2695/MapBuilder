import { create } from 'zustand'
import i18n, { areaKindLabel } from '../i18n'
import type {
  Area,
  AreaKind,
  City,
  CityKind,
  HeightPoint,
  Leader,
  Lighting,
  MapDoc,
  MountainVariant,
  River,
  Road,
  RoadKind,
  Season,
  Selection,
  ShadowQuality,
  Tool,
  Vec2,
} from '../map/types'
import {
  AREA_DEFAULT_COLOR,
  AREA_DEFAULT_DENSITY,
  AREA_DEFAULT_OPACITY,
  CITY_DEFAULT_COLOR,
  GRID_MAX,
  GRID_MIN,
  LEADER_DEFAULT_COLOR,
  LEADER_DEFAULT_SOLDIERS,
  LEADER_SOLDIERS_MAX,
  MAX_VIEW_DIST,
  MIN_VIEW_DIST,
  PEAK_HEIGHT_DEFAULT,
  PEAK_RADIUS_DEFAULT,
  RIVER_DEFAULT_COLOR,
  RIVER_DEFAULT_OPACITY,
  RIVER_DEFAULT_WIDTH,
  WORLD_MAX_SIZE,
  WORLD_MIN_SIZE,
  RELIEF_MAX,
} from '../map/types'
import { nearestSegmentIndex, roadEndpoints, polygonCentroid } from '../map/geometry'
import { parseMapDoc } from '../map/schema'
import { uid, clamp, hashString } from '../map/util'
import { NAME_POOLS } from '../map/names'
import { buildTemplate, type TemplateId } from '../map/templates'
import { createDemoDoc, createEmptyDoc } from '../map/demo'

const HISTORY_LIMIT = 60

let dragBase: MapDoc | null = null
let dragDirty = false
let clipboard: City | Road | River | Area | Leader | null = null
let marchRaf = 0
let marchId: string | null = null
/** March speed in world units per second. */
const MARCH_SPEED = 900

export interface ActiveHandle {
  kind: 'via' | 'vertex' | 'riverPoint'
  id: string
  index: number
}

export type RoadStart = { kind: 'city'; id: string } | { kind: 'point'; point: Vec2 }

/** View-only scene layers that can be toggled from the inspector. */
export type LayerKey = 'cities' | 'roads' | 'rivers' | 'areas' | 'vegetation' | 'peaks' | 'leaders'

export const LAYER_KEYS: LayerKey[] = ['cities', 'roads', 'rivers', 'areas', 'vegetation', 'peaks', 'leaders']

const DEFAULT_LAYERS: Record<LayerKey, boolean> = {
  cities: true,
  roads: true,
  rivers: true,
  areas: true,
  vegetation: true,
  peaks: true,
  leaders: true,
}

interface EditorState {
  doc: MapDoc
  tool: Tool
  areaKind: AreaKind
  selection: Selection
  activeHandle: ActiveHandle | null
  roadStart: RoadStart | null
  draft: Vec2[] | null
  riverDraft: Vec2[] | null
  cursor: Vec2
  /** Terrain height under the cursor, shown in the status bar. */
  cursorY: number
  lighting: Lighting
  viewDist: number
  viewResetToken: number
  focusRequest: { x: number; z: number; token: number } | null
  zoomRequest: { dist: number; token: number } | null
  undoStack: MapDoc[]
  redoStack: MapDoc[]

  /* new-object defaults (tool options) */
  cityKind: CityKind
  citySize: number
  cityColor: string
  cityRot: number
  roadKind: RoadKind
  roadWidth: number
  roadSmooth: boolean
  riverWidth: number
  riverOpacity: number
  riverSmooth: boolean
  areaRounded: boolean
  areaColor: string
  mountainVariant: MountainVariant
  peakHeight: number
  peakRadius: number

  /* leader tool defaults */
  leaderName: string
  leaderSoldiers: number
  leaderColor: string

  /* UI */
  inspectorOpen: boolean
  showLabels: boolean
  shadowQuality: ShadowQuality
  roadSnap: boolean
  season: Season
  /** Leader waiting for a march destination click, if any. */
  marchLeaderId: string | null
  /** Extra cities picked with Shift+click (multi-select). */
  selectedCityIds: string[]
  /** Visibility of scene layers (view preference, not part of the saved doc). */
  layers: Record<LayerKey, boolean>

  /* view / mode */
  setTool: (tool: Tool) => void
  toggleTool: (tool: Tool) => void
  setAreaKind: (kind: AreaKind) => void
  setSelection: (selection: Selection) => void
  setActiveHandle: (handle: ActiveHandle | null) => void
  setCursor: (cursor: Vec2, y?: number) => void
  setRoadStart: (start: RoadStart | null) => void
  setViewDist: (d: number) => void
  setLighting: (lighting: Lighting) => void
  setZoom: (dist: number) => void
  focusOn: (x: number, z: number) => void
  resetView: () => void
  setInspectorOpen: (open: boolean) => void
  setShowLabels: (show: boolean) => void
  setShadowQuality: (quality: ShadowQuality) => void
  setRoadSnap: (snap: boolean) => void
  setSeason: (season: Season) => void
  toggleLayer: (layer: LayerKey) => void
  toggleCitySelection: (id: string) => void
  clearCitySelection: () => void
  deleteSelectedCities: () => void

  /* clipboard + generators */
  copySelection: () => void
  pasteSelection: () => void
  autoName: () => void
  shapeArea: (id: string, mode: 'rect' | 'hex' | 'circle') => void

  setCityKind: (kind: CityKind) => void
  setCitySize: (size: number) => void
  setCityColor: (color: string) => void
  setCityRot: (rot: number) => void
  setRoadKind: (kind: RoadKind) => void
  setRoadWidth: (width: number) => void
  setRoadSmooth: (smooth: boolean) => void
  setRiverWidth: (width: number) => void
  setRiverOpacity: (opacity: number) => void
  setRiverSmooth: (smooth: boolean) => void
  setAreaRounded: (rounded: boolean) => void
  setAreaColor: (color: string) => void
  setMountainVariant: (variant: MountainVariant) => void
  setPeakHeight: (height: number) => void
  setPeakRadius: (radius: number) => void

  setLeaderName: (name: string) => void
  setLeaderSoldiers: (soldiers: number) => void
  setLeaderColor: (color: string) => void

  /* doc */
  setDocName: (name: string) => void
  setWorld: (patch: Omit<Partial<MapDoc['world']>, 'image'> & { image?: MapDoc['world']['image'] | null }) => void
  addCity: (p: Vec2) => void
  patchCity: (id: string, patch: Partial<City>) => void
  patchCityLive: (id: string, patch: Partial<City>) => void
  moveCityLive: (id: string, x: number, z: number) => void

  addLeader: (p: Vec2) => void
  patchLeader: (id: string, patch: Partial<Leader>) => void
  patchLeaderLive: (id: string, patch: Partial<Leader>) => void
  moveLeaderLive: (id: string, x: number, z: number) => void
  /** Arm a leader so the next ground click becomes its march destination. */
  beginMarch: (id: string) => void
  cancelMarch: () => void
  /** Run the army to `p`, committing one undo step when it arrives. */
  orderMarch: (id: string, p: Vec2) => void
  /** Abort a march in progress (used by undo/load/other drags). */
  stopMarch: () => void

  roadClick: (cityId: string) => void
  roadClickGround: (p: Vec2) => void
  patchRoad: (id: string, patch: Partial<MapDoc['roads'][number]>) => void
  patchRoadLive: (id: string, patch: Partial<MapDoc['roads'][number]>) => void
  insertViaAt: (roadId: string, p: Vec2) => void
  moveViaLive: (roadId: string, index: number, p: Vec2) => void
  removeVia: (roadId: string, index: number) => void

  addRiverPoint: (p: Vec2) => void
  closeRiverDraft: () => void
  cancelRiverDraft: () => void
  patchRiver: (id: string, patch: Partial<River>) => void
  patchRiverLive: (id: string, patch: Partial<River>) => void
  insertRiverPointAt: (riverId: string, p: Vec2) => void
  moveRiverPointLive: (riverId: string, index: number, p: Vec2) => void
  removeRiverPoint: (riverId: string, index: number) => void

  addDraftPoint: (p: Vec2) => void
  closeDraft: () => void
  cancelDraft: () => void
  patchArea: (id: string, patch: Partial<Area>) => void
  patchAreaLive: (id: string, patch: Partial<Area>) => void
  moveVertexLive: (areaId: string, index: number, p: Vec2) => void
  removeVertex: (areaId: string, index: number) => void

  addPeak: (p: Vec2) => void
  patchPeak: (id: string, patch: Partial<HeightPoint>) => void
  patchPeakLive: (id: string, patch: Partial<HeightPoint>) => void
  movePeakLive: (id: string, x: number, z: number) => void

  deleteSelection: () => void
  deleteActiveHandle: () => void

  /* history + io */
  undo: () => void
  redo: () => void
  newDoc: () => void
  applyTemplate: (id: TemplateId) => void
  loadDoc: (doc: MapDoc) => void
  importJson: (text: string) => void

  /* drag transactions */
  beginDrag: () => void
  endDrag: () => void
}

function fromStorage(): MapDoc {
  try {
    const raw = localStorage.getItem('mapbuilder.doc.v1')
    if (raw) return parseMapDoc(JSON.parse(raw))
  } catch {
    /* ignore broken drafts */
  }
  return createDemoDoc()
}

function cleanedPath(points: Vec2[]): Vec2[] {
  const out: Vec2[] = []
  for (const p of points) {
    const last = out[out.length - 1]
    if (!last || Math.hypot(p.x - last.x, p.z - last.z) > 8) out.push({ ...p })
  }
  const first = out[0]
  const last = out[out.length - 1]
  if (out.length > 2 && first && last && Math.hypot(first.x - last.x, first.z - last.z) < 8) {
    out.pop()
  }
  return out
}

export const useEditor = create<EditorState>()((set, get) => {
  const commit = (fn: (doc: MapDoc) => void) => {
    set((s) => {
      const doc = structuredClone(s.doc)
      fn(doc)
      doc.meta.updatedAt = new Date().toISOString()
      const undoStack = [...s.undoStack, s.doc]
      if (undoStack.length > HISTORY_LIMIT) undoStack.shift()
      return { doc, undoStack, redoStack: [] }
    })
  }

  const live = (fn: (doc: MapDoc) => void) => {
    dragDirty = true
    set((s) => {
      const doc = structuredClone(s.doc)
      fn(doc)
      return { doc }
    })
  }

  const createRoad = (
    a: string | null,
    b: string | null,
    start: Vec2 | undefined,
    end: Vec2 | undefined,
  ) => {
    const id = uid('r')
    const st = get()
    commit((doc) => {
      doc.roads.push({
        id,
        a,
        b,
        start,
        end,
        via: [],
        kind: st.roadKind,
        width: st.roadWidth,
        smooth: st.roadSmooth,
      })
    })
    set({ roadStart: null, selection: { type: 'road', id } })
  }

  return {
    doc: fromStorage(),
    tool: 'select',
    areaKind: 'forest',
    selection: null,
    activeHandle: null,
    roadStart: null,
    draft: null,
    riverDraft: null,
    cursor: { x: 0, z: 0 },
    cursorY: 0,
    lighting: 'day',
    viewDist: 4700,
    viewResetToken: 0,
    focusRequest: null,
    zoomRequest: null,
    undoStack: [],
    redoStack: [],

    cityKind: 'city',
    citySize: 1,
    cityColor: CITY_DEFAULT_COLOR.city,
    cityRot: 0,
    roadKind: 'land',
    roadWidth: 16,
    roadSmooth: true,
    riverWidth: RIVER_DEFAULT_WIDTH,
    riverOpacity: RIVER_DEFAULT_OPACITY,
    riverSmooth: true,
    areaRounded: false,
    areaColor: AREA_DEFAULT_COLOR.forest,
    mountainVariant: 'snow',
    peakHeight: PEAK_HEIGHT_DEFAULT,
    peakRadius: PEAK_RADIUS_DEFAULT,
    leaderName: '',
    leaderSoldiers: LEADER_DEFAULT_SOLDIERS,
    leaderColor: LEADER_DEFAULT_COLOR,
    inspectorOpen: false,
    showLabels: true,
    shadowQuality: 'high',
    roadSnap: true,
    season: 'summer',
    marchLeaderId: null,
    selectedCityIds: [],
    layers: { ...DEFAULT_LAYERS },

    setTool: (tool) =>
      set((s) => ({
        tool,
        roadStart: null,
        draft: null,
        riverDraft: null,
        activeHandle: null,
        marchLeaderId: null,
        selection: tool === 'select' ? s.selection : null,
      })),
    toggleTool: (tool) => {
      const current = get().tool
      get().setTool(current === tool && tool !== 'select' ? 'select' : tool)
    },
    setAreaKind: (areaKind) => set({ areaKind, areaColor: AREA_DEFAULT_COLOR[areaKind] }),
    setSelection: (selection) => set({ selection, activeHandle: null, marchLeaderId: null }),
    setActiveHandle: (activeHandle) => set({ activeHandle }),
    setCursor: (cursor, y) => set(y === undefined ? { cursor } : { cursor, cursorY: y }),
    setRoadStart: (roadStart) => set({ roadStart }),
    setViewDist: (viewDist) => set({ viewDist }),
    setLighting: (lighting) => set({ lighting }),
    setZoom: (dist) =>
      set((s) => ({
        zoomRequest: {
          dist: Math.round(clamp(dist, MIN_VIEW_DIST, MAX_VIEW_DIST)),
          token: s.zoomRequest ? s.zoomRequest.token + 1 : 1,
        },
      })),
    focusOn: (x, z) =>
      set((s) => ({ focusRequest: { x: Math.round(x), z: Math.round(z), token: s.focusRequest ? s.focusRequest.token + 1 : 1 } })),
    resetView: () => set((s) => ({ viewResetToken: s.viewResetToken + 1 })),
    setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),
    setShowLabels: (showLabels) => set({ showLabels }),
    setShadowQuality: (shadowQuality) => set({ shadowQuality }),
    setRoadSnap: (roadSnap) => set({ roadSnap }),
    setSeason: (season) => set({ season }),
    toggleLayer: (layer) => set((s) => ({ layers: { ...s.layers, [layer]: !s.layers[layer] } })),
    toggleCitySelection: (id) =>
      set((s) => ({
        selectedCityIds: s.selectedCityIds.includes(id)
          ? s.selectedCityIds.filter((c) => c !== id)
          : [...s.selectedCityIds, id],
      })),
    clearCitySelection: () => set({ selectedCityIds: [] }),
    deleteSelectedCities: () => {
      const ids = get().selectedCityIds
      if (!ids.length) return
      const idSet = new Set(ids)
      commit((doc) => {
        for (const id of ids) {
          const city = doc.cities.find((c) => c.id === id)
          if (!city) continue
          for (const road of doc.roads) {
            if (road.a === city.id) {
              road.a = null
              road.start = { x: city.x, z: city.z }
            }
            if (road.b === city.id) {
              road.b = null
              road.end = { x: city.x, z: city.z }
            }
          }
        }
        doc.cities = doc.cities.filter((c) => !idSet.has(c.id))
      })
      set({ selectedCityIds: [], selection: null })
    },

    copySelection: () => {
      const { selection, doc } = get()
      if (!selection) return
      if (selection.type === 'city') {
        clipboard = structuredClone(doc.cities.find((c) => c.id === selection.id) ?? null)
      } else if (selection.type === 'road') {
        clipboard = structuredClone(doc.roads.find((r) => r.id === selection.id) ?? null)
      } else if (selection.type === 'river') {
        clipboard = structuredClone(doc.rivers.find((r) => r.id === selection.id) ?? null)
      } else if (selection.type === 'area') {
        clipboard = structuredClone(doc.areas.find((a) => a.id === selection.id) ?? null)
      } else if (selection.type === 'leader') {
        clipboard = structuredClone(doc.leaders.find((l) => l.id === selection.id) ?? null)
      }
    },
    pasteSelection: () => {
      const clip = clipboard
      if (!clip) return
      const offset = (p: Vec2 | undefined) => (p ? { x: Math.round(p.x + 90), z: Math.round(p.z + 90) } : undefined)
      const clonePoints = (pts: Vec2[]) => pts.map((p) => ({ x: Math.round(p.x + 90), z: Math.round(p.z + 90) }))

      if ('soldiers' in clip) {
        const src = clip as Leader
        const id = uid('ld')
        commit((doc) => {
          doc.leaders.push({
            ...structuredClone(src),
            id,
            x: Math.round(src.x + 90),
            z: Math.round(src.z + 90),
            name: `${src.name}${i18n.t('defaults.copy')}`,
          })
        })
        set({ selection: { type: 'leader', id } })
        return
      }
      if ('kind' in clip && 'name' in clip && 'x' in clip) {
        const src = clip as City
        const id = uid('c')
        commit((doc) => {
          doc.cities.push({
            ...structuredClone(src),
            id,
            x: Math.round(src.x + 90),
            z: Math.round(src.z + 90),
            name: `${src.name}${i18n.t('defaults.copy')}`,
          })
        })
        set({ selection: { type: 'city', id } })
        return
      }
      if ('points' in clip) {
        const src = clip as River
        const id = uid('rv')
        commit((doc) => {
          doc.rivers.push({ ...structuredClone(src), id, points: clonePoints(src.points) })
        })
        set({ selection: { type: 'river', id } })
        return
      }
      if ('polygon' in clip) {
        const src = clip as Area
        const id = uid('a')
        commit((doc) => {
          doc.areas.push({
            ...structuredClone(src),
            id,
            polygon: clonePoints(src.polygon),
            holes: src.holes.map((hole) => clonePoints(hole)),
          })
        })
        set({ selection: { type: 'area', id } })
        return
      }
      const src = clip as Road
      const id = uid('r')
      commit((doc) => {
        doc.roads.push({
          ...structuredClone(src),
          id,
          start: offset(src.start),
          end: offset(src.end),
          via: clonePoints(src.via),
        })
      })
      set({ selection: { type: 'road', id } })
    },
    autoName: () => {
      const lang = i18n.language
      const pool = NAME_POOLS[(lang === 'tc' || lang === 'en' ? lang : 'sc') as 'sc' | 'tc' | 'en']
      const used = new Set<string>()
      const pick = (names: string[], seed: string) => {
        const start = hashString(seed) % names.length
        for (let i = 0; i < names.length; i++) {
          const name = names[(start + i) % names.length]
          if (!used.has(name)) {
            used.add(name)
            return name
          }
        }
        return names[start % names.length]
      }
      const defaultCityRe = new RegExp(`^${i18n.t('defaults.city', { n: 0 }).replace('0', '\\d+')}$`)
      const defaultRiverRe = new RegExp(`^${i18n.t('defaults.river', { n: 0 }).replace('0', '\\d+')}$`)

      commit((doc) => {
        for (const city of doc.cities) {
          if (defaultCityRe.test(city.name)) city.name = pick(pool.city[city.kind], city.id)
        }
        for (const river of doc.rivers) {
          if (defaultRiverRe.test(river.name)) river.name = pick(pool.river, river.id)
        }
        for (const area of doc.areas) {
          const re = new RegExp(`^${areaKindLabel(area.kind)} \\d+$`)
          if (re.test(area.name)) area.name = pick(pool.area[area.kind], area.id)
        }
      })
      set({ selection: null })
    },
    shapeArea: (id, mode) => commit((doc) => {
      const area = doc.areas.find((a) => a.id === id)
      if (!area || area.polygon.length < 3) return
      const pts = area.polygon
      let next: Vec2[]
      if (mode === 'rect') {
        let minX = Infinity
        let minZ = Infinity
        let maxX = -Infinity
        let maxZ = -Infinity
        for (const p of pts) {
          if (p.x < minX) minX = p.x
          if (p.x > maxX) maxX = p.x
          if (p.z < minZ) minZ = p.z
          if (p.z > maxZ) maxZ = p.z
        }
        next = [
          { x: minX, z: minZ },
          { x: maxX, z: minZ },
          { x: maxX, z: maxZ },
          { x: minX, z: maxZ },
        ]
      } else {
        const center = polygonCentroid(pts)
        const sides = mode === 'hex' ? 6 : 12
        const radius =
          pts.reduce((sum, p) => sum + Math.hypot(p.x - center.x, p.z - center.z), 0) / pts.length
        const start = Math.atan2(pts[0].z - center.z, pts[0].x - center.x)
        next = Array.from({ length: sides }, (_, i) => {
          const angle = start + (i / sides) * Math.PI * 2
          return { x: center.x + Math.cos(angle) * radius, z: center.z + Math.sin(angle) * radius }
        })
      }
      area.polygon = next.map((p) => ({ x: Math.round(p.x), z: Math.round(p.z) }))
    }),

    setCityKind: (cityKind) => set({ cityKind, cityColor: CITY_DEFAULT_COLOR[cityKind] }),
    setCitySize: (citySize) => set({ citySize }),
    setCityColor: (cityColor) => set({ cityColor }),
    setCityRot: (cityRot) => set({ cityRot }),
    setRoadKind: (roadKind) => set({ roadKind }),
    setRoadWidth: (roadWidth) => set({ roadWidth }),
    setRoadSmooth: (roadSmooth) => set({ roadSmooth }),
    setRiverWidth: (riverWidth) => set({ riverWidth }),
    setRiverOpacity: (riverOpacity) => set({ riverOpacity }),
    setRiverSmooth: (riverSmooth) => set({ riverSmooth }),
    setAreaRounded: (areaRounded) => set({ areaRounded }),
    setAreaColor: (areaColor) => set({ areaColor }),
    setMountainVariant: (mountainVariant) => set({ mountainVariant }),
    setPeakHeight: (peakHeight) => set({ peakHeight }),
    setPeakRadius: (peakRadius) => set({ peakRadius }),
    setLeaderName: (leaderName) => set({ leaderName }),
    setLeaderSoldiers: (leaderSoldiers) =>
      set({ leaderSoldiers: Math.round(clamp(leaderSoldiers, 1, LEADER_SOLDIERS_MAX)) }),
    setLeaderColor: (leaderColor) => set({ leaderColor }),

    setDocName: (name) => commit((d) => { d.meta.name = name }),
    addPeak: (p) => {
      const id = uid('pk')
      const st = get()
      const index = (st.doc.world.peaks?.length ?? 0) + 1
      commit((doc) => {
        doc.world.peaks = [
          ...(doc.world.peaks ?? []),
          {
            id,
            name: i18n.t('defaults.peak', { n: index }),
            x: Math.round(p.x),
            z: Math.round(p.z),
            height: st.peakHeight,
            radius: st.peakRadius,
          },
        ]
      })
      set({ selection: { type: 'peak', id } })
    },
    patchPeak: (id, patch) => commit((doc) => {
      const peak = doc.world.peaks?.find((p) => p.id === id)
      if (peak) Object.assign(peak, patch)
    }),
    patchPeakLive: (id, patch) => live((doc) => {
      const peak = doc.world.peaks?.find((p) => p.id === id)
      if (peak) Object.assign(peak, patch)
    }),
    movePeakLive: (id, x, z) => live((doc) => {
      const peak = doc.world.peaks?.find((p) => p.id === id)
      if (peak) {
        peak.x = Math.round(x)
        peak.z = Math.round(z)
      }
    }),
    setWorld: (patch) => commit((d) => {
      if (patch.size !== undefined) {
        d.world.size = Math.round(clamp(patch.size, WORLD_MIN_SIZE, WORLD_MAX_SIZE))
      }
      if (patch.grid !== undefined) {
        d.world.grid = Math.round(clamp(patch.grid, GRID_MIN, GRID_MAX))
      }
      if (patch.relief !== undefined) {
        d.world.relief = Math.round(clamp(patch.relief, 0, RELIEF_MAX))
      }
      if (patch.seed !== undefined) {
        d.world.seed = Math.round(patch.seed)
      }
      if (patch.image !== undefined) {
        if (patch.image === null) delete d.world.image
        else d.world.image = patch.image
      }
    }),

    addCity: (p) => {
      const id = uid('c')
      const st = get()
      const index = st.doc.cities.length + 1
      commit((doc) => {
        doc.cities.push({
          id,
          name: i18n.t('defaults.city', { n: index }),
          x: Math.round(p.x),
          z: Math.round(p.z),
          kind: st.cityKind,
          size: st.citySize,
          color: st.cityColor,
          rot: st.cityRot,
        })
      })
      set({ selection: { type: 'city', id } })
    },
    patchCity: (id, patch) => commit((doc) => {
      const city = doc.cities.find((c) => c.id === id)
      if (city) Object.assign(city, patch)
    }),
    patchCityLive: (id, patch) => live((doc) => {
      const city = doc.cities.find((c) => c.id === id)
      if (city) Object.assign(city, patch)
    }),
    moveCityLive: (id, x, z) => live((doc) => {
      const city = doc.cities.find((c) => c.id === id)
      if (city) {
        city.x = Math.round(x)
        city.z = Math.round(z)
      }
    }),

    addLeader: (p) => {
      const id = uid('ld')
      const st = get()
      const index = st.doc.leaders.length + 1
      const name = st.leaderName.trim() || i18n.t('defaults.leader', { n: index })
      commit((doc) => {
        doc.leaders.push({
          id,
          name,
          x: Math.round(p.x),
          z: Math.round(p.z),
          soldiers: Math.round(clamp(st.leaderSoldiers, 1, LEADER_SOLDIERS_MAX)),
          color: st.leaderColor,
          rot: 0,
        })
      })
      set({ selection: { type: 'leader', id } })
    },
    patchLeader: (id, patch) => commit((doc) => {
      const leader = doc.leaders.find((l) => l.id === id)
      if (leader) Object.assign(leader, patch)
    }),
    patchLeaderLive: (id, patch) => live((doc) => {
      const leader = doc.leaders.find((l) => l.id === id)
      if (leader) Object.assign(leader, patch)
    }),
    moveLeaderLive: (id, x, z) => live((doc) => {
      const leader = doc.leaders.find((l) => l.id === id)
      if (leader) {
        leader.x = Math.round(x)
        leader.z = Math.round(z)
      }
    }),

    beginMarch: (id) => {
      get().stopMarch()
      const leader = get().doc.leaders.find((l) => l.id === id)
      if (!leader) return
      set({ tool: 'select', selection: { type: 'leader', id }, marchLeaderId: id })
    },
    cancelMarch: () => set({ marchLeaderId: null }),
    stopMarch: () => {
      if (marchRaf) {
        cancelAnimationFrame(marchRaf)
        marchRaf = 0
      }
      if (!marchId) return
      marchId = null
      // A march runs inside a drag transaction, so close it to land one undo step.
      if (dragBase) get().endDrag()
      set({ marchLeaderId: null })
    },
    orderMarch: (id, p) => {
      const st = get()
      st.stopMarch()
      const leader = st.doc.leaders.find((l) => l.id === id)
      if (!leader) return

      const fromX = leader.x
      const fromZ = leader.z
      const toX = Math.round(p.x)
      const toZ = Math.round(p.z)
      const distance = Math.hypot(toX - fromX, toZ - fromZ)
      set({ marchLeaderId: null })
      if (distance < 2) return

      const rot = (Math.atan2(toX - fromX, toZ - fromZ) * 180) / Math.PI
      const duration = Math.min(14000, Math.max(700, (distance / MARCH_SPEED) * 1000))
      const start = performance.now()

      get().beginDrag()
      marchId = id
      const step = () => {
        if (marchId !== id) return
        const t = Math.min(1, (performance.now() - start) / duration)
        // Ease in and out so the block starts and stops like troops, not a slider.
        const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
        live((doc) => {
          const target = doc.leaders.find((l) => l.id === id)
          if (!target) return
          target.x = Math.round(fromX + (toX - fromX) * eased)
          target.z = Math.round(fromZ + (toZ - fromZ) * eased)
          target.rot = (rot + 360) % 360
        })
        if (t >= 1) {
          marchRaf = 0
          marchId = null
          get().endDrag()
          return
        }
        marchRaf = requestAnimationFrame(step)
      }
      marchRaf = requestAnimationFrame(step)
    },

    roadClick: (cityId) => {
      const { roadStart, doc } = get()
      if (!roadStart) {
        set({ roadStart: { kind: 'city', id: cityId } })
        return
      }
      if (roadStart.kind === 'city' && roadStart.id === cityId) {
        set({ roadStart: null })
        return
      }
      if (roadStart.kind === 'city') {
        const existing = doc.roads.find(
          (r) =>
            (r.a === roadStart.id && r.b === cityId) ||
            (r.a === cityId && r.b === roadStart.id),
        )
        if (existing) {
          set({ roadStart: null, selection: { type: 'road', id: existing.id } })
          return
        }
        createRoad(roadStart.id, cityId, undefined, undefined)
        return
      }

      const city = doc.cities.find((c) => c.id === cityId)
      if (!city) return
      createRoad(null, cityId, roadStart.point, undefined)
    },
    roadClickGround: (p) => {
      const { roadStart, doc, roadSnap } = get()
      const point = { x: Math.round(p.x), z: Math.round(p.z) }
      // Optional endpoint snap: a click near a city connects to it instead.
      if (roadSnap) {
        const near = doc.cities.find((c) => Math.hypot(point.x - c.x, point.z - c.z) <= 140)
        if (near) {
          get().roadClick(near.id)
          return
        }
      }
      if (!roadStart) {
        set({ roadStart: { kind: 'point', point } })
        return
      }
      const start = roadStart.kind === 'city'
        ? doc.cities.find((c) => c.id === roadStart.id)
        : roadStart.point
      if (!start) {
        set({ roadStart: null })
        return
      }
      if (Math.hypot(point.x - start.x, point.z - start.z) < 8) {
        set({ roadStart: null })
        return
      }
      if (roadStart.kind === 'city') {
        createRoad(roadStart.id, null, undefined, point)
      } else {
        createRoad(null, null, roadStart.point, point)
      }
    },
    patchRoad: (id, patch) => commit((doc) => {
      const road = doc.roads.find((r) => r.id === id)
      if (road) Object.assign(road, patch)
    }),
    patchRoadLive: (id, patch) => live((doc) => {
      const road = doc.roads.find((r) => r.id === id)
      if (road) Object.assign(road, patch)
    }),
    insertViaAt: (roadId, p) => commit((doc) => {
      const road = doc.roads.find((r) => r.id === roadId)
      if (!road) return
      const ends = roadEndpoints(road, doc.cities)
      if (!ends) return
      const anchors = [ends.a, ...road.via, ends.b]
      const index = nearestSegmentIndex(anchors, p)
      road.via.splice(index, 0, { x: Math.round(p.x), z: Math.round(p.z) })
    }),
    moveViaLive: (roadId, index, p) => live((doc) => {
      const road = doc.roads.find((r) => r.id === roadId)
      if (road && road.via[index]) {
        road.via[index] = { x: Math.round(p.x), z: Math.round(p.z) }
      }
    }),
    removeVia: (roadId, index) => commit((doc) => {
      const road = doc.roads.find((r) => r.id === roadId)
      if (road) road.via.splice(index, 1)
    }),

    addRiverPoint: (p) => set((s) => {
      const point = { x: Math.round(p.x), z: Math.round(p.z) }
      if (!s.riverDraft) return { riverDraft: [point] }
      const last = s.riverDraft[s.riverDraft.length - 1]
      if (Math.hypot(point.x - last.x, point.z - last.z) < 8) return {}
      return { riverDraft: [...s.riverDraft, point] }
    }),
    closeRiverDraft: () => {
      const st = get()
      const source = st.riverDraft
      const points = source ? cleanedPath(source) : []
      if (points.length < 2) {
        set({ riverDraft: null })
        return
      }
      const id = uid('rv')
      const n = st.doc.rivers.length + 1
      commit((doc) => {
        doc.rivers.push({
          id,
          name: i18n.t('defaults.river', { n }),
          points,
          width: st.riverWidth,
          color: RIVER_DEFAULT_COLOR,
          opacity: st.riverOpacity,
          smooth: st.riverSmooth,
        })
      })
      set({ riverDraft: null, selection: { type: 'river', id } })
    },
    cancelRiverDraft: () => set({ riverDraft: null }),
    patchRiver: (id, patch) => commit((doc) => {
      const river = doc.rivers.find((r) => r.id === id)
      if (river) Object.assign(river, patch)
    }),
    patchRiverLive: (id, patch) => live((doc) => {
      const river = doc.rivers.find((r) => r.id === id)
      if (river) Object.assign(river, patch)
    }),
    insertRiverPointAt: (riverId, p) => commit((doc) => {
      const river = doc.rivers.find((r) => r.id === riverId)
      if (!river) return
      const index = nearestSegmentIndex(river.points, p)
      river.points.splice(index, 0, { x: Math.round(p.x), z: Math.round(p.z) })
    }),
    moveRiverPointLive: (riverId, index, p) => live((doc) => {
      const river = doc.rivers.find((r) => r.id === riverId)
      if (river && river.points[index]) {
        river.points[index] = { x: Math.round(p.x), z: Math.round(p.z) }
      }
    }),
    removeRiverPoint: (riverId, index) => {
      const river = get().doc.rivers.find((r) => r.id === riverId)
      if (!river) return
      if (river.points.length <= 2) {
        commit((doc) => {
          doc.rivers = doc.rivers.filter((r) => r.id !== riverId)
        })
        set({ selection: null })
        return
      }
      commit((doc) => {
        const target = doc.rivers.find((r) => r.id === riverId)
        if (target) target.points.splice(index, 1)
      })
    },

    addDraftPoint: (p) => set((s) => {
      const point = { x: Math.round(p.x), z: Math.round(p.z) }
      if (!s.draft) return { draft: [point] }
      const last = s.draft[s.draft.length - 1]
      if (Math.hypot(point.x - last.x, point.z - last.z) < 8) return {}
      return { draft: [...s.draft, point] }
    }),
    closeDraft: () => {
      const st = get()
      const source = st.draft
      const points = source ? cleanedPath(source) : []
      if (points.length < 3) {
        set({ draft: null })
        return
      }
      const id = uid('a')
      const kind = st.areaKind
      commit((doc) => {
        const n = doc.areas.filter((a) => a.kind === kind).length + 1
        doc.areas.push({
          id,
          name: `${areaKindLabel(kind)} ${n}`,
          kind,
          polygon: points,
          holes: [],
          density: AREA_DEFAULT_DENSITY[kind],
          color: st.areaColor,
          opacity: AREA_DEFAULT_OPACITY[kind],
          variant: kind === 'mountain' ? st.mountainVariant : undefined,
          rounded: st.areaRounded,
        })
      })
      set({ draft: null, selection: { type: 'area', id } })
    },
    cancelDraft: () => set({ draft: null, riverDraft: null }),
    patchArea: (id, patch) => commit((doc) => {
      const area = doc.areas.find((a) => a.id === id)
      if (area) Object.assign(area, patch)
    }),
    patchAreaLive: (id, patch) => live((doc) => {
      const area = doc.areas.find((a) => a.id === id)
      if (area) Object.assign(area, patch)
    }),
    moveVertexLive: (areaId, index, p) => live((doc) => {
      const area = doc.areas.find((a) => a.id === areaId)
      if (area && area.polygon[index]) {
        area.polygon[index] = { x: Math.round(p.x), z: Math.round(p.z) }
      }
    }),
    removeVertex: (areaId, index) => {
      const area = get().doc.areas.find((a) => a.id === areaId)
      if (!area) return
      if (area.polygon.length <= 3) {
        commit((doc) => {
          doc.areas = doc.areas.filter((a) => a.id !== areaId)
        })
        set({ selection: null })
        return
      }
      commit((doc) => {
        const target = doc.areas.find((a) => a.id === areaId)
        if (target) target.polygon.splice(index, 1)
      })
    },

    deleteSelection: () => {
      const selection = get().selection
      if (!selection) return
      get().stopMarch()
      commit((doc) => {
        if (selection.type === 'city') {
          const city = doc.cities.find((c) => c.id === selection.id)
          if (city) {
            for (const road of doc.roads) {
              if (road.a === city.id) {
                road.a = null
                road.start = { x: city.x, z: city.z }
              }
              if (road.b === city.id) {
                road.b = null
                road.end = { x: city.x, z: city.z }
              }
            }
          }
          doc.cities = doc.cities.filter((c) => c.id !== selection.id)
        } else if (selection.type === 'road') {
          doc.roads = doc.roads.filter((r) => r.id !== selection.id)
        } else if (selection.type === 'river') {
          doc.rivers = doc.rivers.filter((r) => r.id !== selection.id)
        } else if (selection.type === 'peak') {
          doc.world.peaks = (doc.world.peaks ?? []).filter((p) => p.id !== selection.id)
        } else if (selection.type === 'leader') {
          doc.leaders = doc.leaders.filter((l) => l.id !== selection.id)
        } else {
          doc.areas = doc.areas.filter((a) => a.id !== selection.id)
        }
      })
      set({ selection: null })
    },
    deleteActiveHandle: () => {
      const handle = get().activeHandle
      if (!handle) return
      if (handle.kind === 'via') get().removeVia(handle.id, handle.index)
      else if (handle.kind === 'riverPoint') get().removeRiverPoint(handle.id, handle.index)
      else get().removeVertex(handle.id, handle.index)
      set({ activeHandle: null })
    },

    undo: () => {
      get().stopMarch()
      set((s) => {
        if (!s.undoStack.length) return {}
        const previous = s.undoStack[s.undoStack.length - 1]
        return {
          doc: previous,
          undoStack: s.undoStack.slice(0, -1),
          redoStack: [...s.redoStack, s.doc],
          selection: null,
          activeHandle: null,
          draft: null,
          riverDraft: null,
          roadStart: null,
        }
      })
    },
    redo: () => {
      get().stopMarch()
      set((s) => {
        if (!s.redoStack.length) return {}
        const next = s.redoStack[s.redoStack.length - 1]
        return {
          doc: next,
          redoStack: s.redoStack.slice(0, -1),
          undoStack: [...s.undoStack, s.doc],
          selection: null,
          activeHandle: null,
          draft: null,
          riverDraft: null,
          roadStart: null,
        }
      })
    },
    newDoc: () => {
      get().stopMarch()
      set((s) => ({
        doc: createEmptyDoc(),
        selection: null,
        draft: null,
        riverDraft: null,
        roadStart: null,
        activeHandle: null,
        undoStack: [...s.undoStack, s.doc],
        redoStack: [],
        inspectorOpen: false,
      }))
    },
    applyTemplate: (id) => {
      get().stopMarch()
      set((s) => ({
        doc: buildTemplate(id),
        selection: null,
        draft: null,
        riverDraft: null,
        roadStart: null,
        activeHandle: null,
        undoStack: [...s.undoStack, s.doc],
        redoStack: [],
        inspectorOpen: false,
      }))
    },
    loadDoc: (doc) => {
      get().stopMarch()
      set((s) => ({
        doc,
        selection: null,
        draft: null,
        riverDraft: null,
        roadStart: null,
        activeHandle: null,
        undoStack: [...s.undoStack, s.doc],
        redoStack: [],
        inspectorOpen: false,
      }))
    },
    importJson: (text) => {
      const doc = parseMapDoc(JSON.parse(text))
      get().loadDoc(doc)
    },

    beginDrag: () => {
      dragBase = get().doc
      dragDirty = false
    },
    endDrag: () => {
      if (dragDirty && dragBase) {
        const base = dragBase
        set((s) => {
          const undoStack = [...s.undoStack, base]
          if (undoStack.length > HISTORY_LIMIT) undoStack.shift()
          return { undoStack, redoStack: [] }
        })
      }
      dragBase = null
      dragDirty = false
    },
  }
})
