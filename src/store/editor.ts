import { create } from 'zustand'
import i18n, { areaKindLabel } from '../i18n'
import type { Area, AreaKind, City, MapDoc, River, Selection, Tool, Vec2 } from '../map/types'
import {
  AREA_DEFAULT_COLOR,
  AREA_DEFAULT_DENSITY,
  AREA_DEFAULT_OPACITY,
  RIVER_DEFAULT_COLOR,
  RIVER_DEFAULT_OPACITY,
  RIVER_DEFAULT_WIDTH,
} from '../map/types'
import { nearestSegmentIndex } from '../map/geometry'
import { parseMapDoc } from '../map/schema'
import { uid } from '../map/util'
import { createDemoDoc, createEmptyDoc } from '../map/demo'

const HISTORY_LIMIT = 60

let dragBase: MapDoc | null = null
let dragDirty = false

export interface ActiveHandle {
  kind: 'via' | 'vertex' | 'riverPoint'
  id: string
  index: number
}

interface EditorState {
  doc: MapDoc
  tool: Tool
  areaKind: AreaKind
  selection: Selection
  activeHandle: ActiveHandle | null
  roadStart: string | null
  draft: Vec2[] | null
  riverDraft: Vec2[] | null
  cursor: Vec2
  viewDist: number
  viewResetToken: number
  undoStack: MapDoc[]
  redoStack: MapDoc[]

  /* view / mode */
  setTool: (tool: Tool) => void
  setAreaKind: (kind: AreaKind) => void
  setSelection: (selection: Selection) => void
  setActiveHandle: (handle: ActiveHandle | null) => void
  setCursor: (cursor: Vec2) => void
  setRoadStart: (id: string | null) => void
  setViewDist: (d: number) => void
  resetView: () => void

  /* doc */
  setDocName: (name: string) => void
  addCity: (p: Vec2) => void
  patchCity: (id: string, patch: Partial<City>) => void
  patchCityLive: (id: string, patch: Partial<City>) => void
  moveCityLive: (id: string, x: number, z: number) => void

  roadClick: (cityId: string) => void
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

  deleteSelection: () => void
  deleteActiveHandle: () => void

  /* history + io */
  undo: () => void
  redo: () => void
  newDoc: () => void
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
    viewDist: 4700,
    viewResetToken: 0,
    undoStack: [],
    redoStack: [],

    setTool: (tool) =>
      set({
        tool,
        roadStart: null,
        draft: null,
        riverDraft: null,
        activeHandle: null,
        selection: tool === 'select' ? get().selection : null,
      }),
    setAreaKind: (areaKind) => set({ areaKind }),
    setSelection: (selection) => set({ selection, activeHandle: null }),
    setActiveHandle: (activeHandle) => set({ activeHandle }),
    setCursor: (cursor) => set({ cursor }),
    setRoadStart: (roadStart) => set({ roadStart }),
    setViewDist: (viewDist) => set({ viewDist }),
    resetView: () => set((s) => ({ viewResetToken: s.viewResetToken + 1 })),
    setDocName: (name) => commit((d) => { d.meta.name = name }),

    addCity: (p) => {
      const id = uid('c')
      const index = get().doc.cities.length + 1
      commit((doc) => {
        doc.cities.push({
          id,
          name: i18n.t('defaults.city', { n: index }),
          x: Math.round(p.x),
          z: Math.round(p.z),
          kind: 'city',
          size: 1,
          color: '#f6e7c5',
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

    roadClick: (cityId) => {
      const { roadStart, doc } = get()
      if (!roadStart) {
        set({ roadStart: cityId })
        return
      }
      if (roadStart === cityId) {
        set({ roadStart: null })
        return
      }
      const existing = doc.roads.find(
        (r) => (r.a === roadStart && r.b === cityId) || (r.a === cityId && r.b === roadStart),
      )
      if (existing) {
        set({ roadStart: null, selection: { type: 'road', id: existing.id } })
        return
      }
      const id = uid('r')
      const from = roadStart
      commit((d) => {
        d.roads.push({
          id,
          a: from,
          b: cityId,
          via: [],
          kind: 'land',
          width: 16,
          smooth: true,
        })
      })
      set({ roadStart: null, selection: { type: 'road', id } })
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
      const a = doc.cities.find((c) => c.id === road.a)
      const b = doc.cities.find((c) => c.id === road.b)
      if (!a || !b) return
      const anchors = [a, ...road.via, b]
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
          width: RIVER_DEFAULT_WIDTH,
          color: RIVER_DEFAULT_COLOR,
          opacity: RIVER_DEFAULT_OPACITY,
          smooth: true,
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
      const cleaned = source ? cleanedPath(source) : []
      const points = cleaned.length > 3 ? cleaned : cleaned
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
          color: AREA_DEFAULT_COLOR[kind],
          opacity: AREA_DEFAULT_OPACITY[kind],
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
      commit((doc) => {
        if (selection.type === 'city') {
          doc.cities = doc.cities.filter((c) => c.id !== selection.id)
          doc.roads = doc.roads.filter((r) => r.a !== selection.id && r.b !== selection.id)
        } else if (selection.type === 'road') {
          doc.roads = doc.roads.filter((r) => r.id !== selection.id)
        } else if (selection.type === 'river') {
          doc.rivers = doc.rivers.filter((r) => r.id !== selection.id)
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

    undo: () => set((s) => {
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
    }),
    redo: () => set((s) => {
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
    }),
    newDoc: () => set((s) => ({
      doc: createEmptyDoc(),
      selection: null,
      draft: null,
      riverDraft: null,
      roadStart: null,
      activeHandle: null,
      undoStack: [...s.undoStack, s.doc],
      redoStack: [],
    })),
    loadDoc: (doc) => set((s) => ({
      doc,
      selection: null,
      draft: null,
      riverDraft: null,
      roadStart: null,
      activeHandle: null,
      undoStack: [...s.undoStack, s.doc],
      redoStack: [],
    })),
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
