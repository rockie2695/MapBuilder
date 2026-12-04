import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { areaOutline, polygonCentroid } from '../map/geometry'
import { reliefHeight } from '../map/terrain'
import { useEditor } from '../store/editor'
import { rendererRef } from './rendererRef'

interface LabelTarget {
  id: string
  name: string
  className: string
  x: number
  z: number
  y: number
}

/**
 * City and region name labels drawn as plain DOM on top of the canvas.
 * Lives outside the R3F tree: labels are positioned by projecting their world
 * anchor with the live camera in a requestAnimationFrame loop. This avoids the
 * drei <Html> mount-order quirk where the first sibling label never appears.
 */
export function SceneLabels() {
  const cities = useEditor((s) => s.doc.cities)
  const areas = useEditor((s) => s.doc.areas)
  const selection = useEditor((s) => s.selection)
  const showLabels = useEditor((s) => s.showLabels)
  const world = useEditor((s) => s.doc.world)
  const divs = useRef<Record<string, HTMLDivElement | null>>({})

  const targets = useMemo<LabelTarget[]>(() => {
    const out: LabelTarget[] = []

    for (const city of cities) {
      const selected = selection?.type === 'city' && selection.id === city.id
      out.push({
        id: `c${city.id}`,
        name: city.name,
        className: `city-label${selected ? ' is-selected' : ''}`,
        x: city.x,
        z: city.z,
        y: reliefHeight(city.x, city.z, world) + 66 * city.size * 1.3 + 24,
      })
    }

    for (const area of areas) {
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
      })
    }

    return out
  }, [cities, areas, selection, world])

  useEffect(() => {
    let raf = 0
    const world3 = new THREE.Vector3()

    const tick = () => {
      const camera = rendererRef.camera
      if (camera) {
        const w = window.innerWidth
        const h = window.innerHeight
        for (const target of targets) {
          const el = divs.current[target.id]
          if (!el) continue
          world3.set(target.x, target.y, target.z)
          world3.project(camera)
          const px = (world3.x * w) / 2 + w / 2
          const py = (-world3.y * h) / 2 + h / 2
          const onScreen = world3.z > -1 && world3.z < 1
          el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`
          el.style.display = onScreen ? 'block' : 'none'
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