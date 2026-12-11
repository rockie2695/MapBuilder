import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { HeightPoint } from '../map/types'
import { areaOutline, polygonCentroid } from '../map/geometry'
import { reliefHeight } from '../map/terrain'
import { useEditor } from '../store/editor'
import { rendererRef } from './rendererRef'

/** Stable empty reference so the store selector never allocates (zustand v5). */
const EMPTY_PEAKS: HeightPoint[] = []

interface LabelTarget {
  id: string
  name: string
  className: string
  x: number
  z: number
  y: number
  /** Collision box size in px, estimated from the name and the CSS for the class. */
  w: number
  h: number
  /** Camera distance past which the label is dropped (Infinity = always shown). */
  maxDistance: number
  /** Lower sorts first, so important labels win the collision pass. */
  priority: number
  /** Selected objects keep their label no matter how far away the camera is. */
  pinned: boolean
}

/** Approximate rendered label width: CJK glyphs are square, latin ones ~0.65em. */
function labelWidth(name: string, cjk: number, latin: number, pad: number) {
  let width = pad
  for (const ch of name) width += ch.charCodeAt(0) > 0x2e80 ? cjk : latin
  return width
}

const CITY_LABEL = { cjk: 14.2, latin: 8.4, pad: 16, h: 23 }
const AREA_LABEL = { cjk: 14, latin: 7.5, pad: 22, h: 20 }

/**
 * Label level-of-detail: capitals, ports and passes always read, county seats
 * only appear once the camera is close (2800 units), landscape labels fade out
 * at 3000–4200. Whatever survives the distance test then goes through a
 * rectangle-collision pass so dense historical maps never turn into a pile-up.
 */
const AREA_MAX_DISTANCE: Record<string, number> = {
  territory: Infinity,
  water: 3000,
  mountain: 4200,
  forest: 4200,
  grass: 4200,
  farm: 4200,
  desert: 4200,
}

const CITY_MAX_DISTANCE: Record<string, number> = {
  city: Infinity,
  town: Infinity,
  port: Infinity,
  pass: Infinity,
  county: 2800,
}

/** Height-point labels show name plus the signed height in world units. */
const PEAK_LABEL = { cjk: 12.5, latin: 7.2, pad: 18, h: 21 }

/**
 * City and region name labels drawn as plain DOM on top of the canvas.
 * Lives outside the R3F tree: labels are positioned by projecting their world
 * anchor with the live camera in a requestAnimationFrame loop. This avoids the
 * drei <Html> mount-order quirk where the first sibling label never appears.
 */
export function SceneLabels() {
  const cities = useEditor((s) => s.doc.cities)
  const areas = useEditor((s) => s.doc.areas)
  const peaks = useEditor((s) => s.doc.world.peaks ?? EMPTY_PEAKS)
  const selection = useEditor((s) => s.selection)
  const selectedCityIds = useEditor((s) => s.selectedCityIds)
  const showLabels = useEditor((s) => s.showLabels)
  const layers = useEditor((s) => s.layers)
  const world = useEditor((s) => s.doc.world)
  const divs = useRef<Record<string, HTMLDivElement | null>>({})

  const targets = useMemo<LabelTarget[]>(() => {
    const out: LabelTarget[] = []

    const selectedIds =
      selection?.type === 'city' ? new Set([selection.id, ...selectedCityIds]) : new Set(selectedCityIds)

    for (const city of layers.cities ? cities : []) {
      const selected = selectedIds.has(city.id)
      const isCounty = city.kind === 'county'
      out.push({
        id: `c${city.id}`,
        name: city.name,
        className: `city-label${selected ? ' is-selected' : ''}`,
        x: city.x,
        z: city.z,
        y:
          reliefHeight(city.x, city.z, world) +
          (isCounty ? 34 * city.size * 1.3 + 14 : 66 * city.size * 1.3 + 24),
        w: labelWidth(city.name, CITY_LABEL.cjk, CITY_LABEL.latin, CITY_LABEL.pad),
        h: CITY_LABEL.h,
        maxDistance: CITY_MAX_DISTANCE[city.kind] ?? Infinity,
        priority: selected ? 0 : isCounty ? 2 : 1,
        pinned: selected,
      })
    }

    for (const area of layers.areas ? areas : []) {
      const outline = areaOutline(area)
      if (outline.length < 3) continue
      const center = polygonCentroid(outline)
      out.push({
        id: `a${area.id}`,
        name: area.name,
        className: 'area-label',
        x: center.x,
        z: center.z,
        y: (area.kind === 'mountain' ? 150 : 40) + reliefHeight(center.x, center.z, world),
        w: labelWidth(area.name, AREA_LABEL.cjk, AREA_LABEL.latin, AREA_LABEL.pad),
        h: AREA_LABEL.h,
        maxDistance: AREA_MAX_DISTANCE[area.kind] ?? Infinity,
        priority: area.kind === 'territory' ? 1 : 2,
        pinned: false,
      })
    }

    for (const peak of layers.peaks ? peaks : []) {
      const selected = selection?.type === 'peak' && selection.id === peak.id
      const name = `${peak.name ?? ''} ${peak.height > 0 ? '▲' : '▼'}${Math.abs(Math.round(peak.height))}`
      out.push({
        id: `p${peak.id}`,
        name,
        className: `peak-label${selected ? ' is-selected' : ''}`,
        x: peak.x,
        z: peak.z,
        y: reliefHeight(peak.x, peak.z, world) + Math.max(34, Math.min(220, Math.abs(peak.height))) + 46,
        w: labelWidth(name, PEAK_LABEL.cjk, PEAK_LABEL.latin, PEAK_LABEL.pad),
        h: PEAK_LABEL.h,
        maxDistance: Infinity,
        priority: selected ? 0 : 2,
        pinned: selected,
      })
    }

    // Higher priority first: when labels compete for the same pixels the
    // capital (and the current selection) keeps its spot.
    out.sort((a, b) => a.priority - b.priority)
    return out
  }, [cities, areas, peaks, selection, selectedCityIds, world, layers])

  useEffect(() => {
    let raf = 0
    const world3 = new THREE.Vector3()
    const anchor = new THREE.Vector3()
    const boxes: { l: number; t: number; r: number; b: number }[] = []

    const tick = () => {
      const camera = rendererRef.camera
      if (camera) {
        const w = window.innerWidth
        const h = window.innerHeight
        boxes.length = 0
        for (const target of targets) {
          const el = divs.current[target.id]
          if (!el) continue
          world3.set(target.x, target.y, target.z)
          world3.project(camera)
          const px = (world3.x * w) / 2 + w / 2
          const py = (-world3.y * h) / 2 + h / 2
          const onScreen = world3.z > -1 && world3.z < 1

          let visible = onScreen
          if (visible && !target.pinned) {
            anchor.set(target.x, target.y, target.z)
            if (camera.position.distanceTo(anchor) > target.maxDistance) visible = false
          }
          if (visible) {
            const halfW = target.w / 2
            const halfH = target.h / 2
            const box = {
              l: px - halfW,
              t: py - halfH,
              r: px + halfW,
              b: py + halfH,
            }
            const collides = boxes.some(
              (other) => box.l < other.r && box.r > other.l && box.t < other.b && box.b > other.t,
            )
            if (collides) visible = false
            else boxes.push(box)
          }

          el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`
          el.style.display = visible ? 'block' : 'none'
        }
      }
      raf = requestAnimationFrame(tick)
    }

    tick()
    return () => cancelAnimationFrame(raf)
  }, [targets])

  if (!showLabels) return null

  return (
    <div className="pointer-events-none absolute inset-0 z-[6] overflow-hidden">
      {targets.map((target) => (
        <div
          key={target.id}
          ref={(el) => {
            divs.current[target.id] = el
          }}
          className={target.className}
          style={{ position: 'absolute', top: 0, left: 0, display: 'none' }}
        >
          {target.name}
        </div>
      ))}
    </div>
  )
}