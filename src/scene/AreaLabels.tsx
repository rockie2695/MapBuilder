import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Area } from '../map/types'
import { areaOutline, polygonCentroid } from '../map/geometry'
import { useEditor } from '../store/editor'
import { rendererRef } from './rendererRef'

interface LabelTarget {
  id: string
  name: string
  x: number
  z: number
  y: number
}

/**
 * Region name labels drawn as plain DOM on top of the canvas.
 * Lives outside the R3F tree: labels are positioned by projecting each
 * area centroid with the live camera in a requestAnimationFrame loop.
 */
export function AreaLabels() {
  const areas = useEditor((s) => s.doc.areas)
  const divs = useRef<Record<string, HTMLDivElement | null>>({})

  const targets = useMemo<LabelTarget[]>(() => {
    return areas.flatMap((area: Area) => {
      const outline = areaOutline(area)
      if (outline.length < 3) return []
      const center = polygonCentroid(outline)
      return [
        {
          id: area.id,
          name: area.name,
          x: center.x,
          z: center.z,
          y: area.kind === 'mountain' ? 150 : 40,
        },
      ]
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areas])

  useEffect(() => {
    let raf = 0
    const world = new THREE.Vector3()

    const tick = () => {
      const camera = rendererRef.camera
      if (camera) {
        const w = window.innerWidth
        const h = window.innerHeight
        for (const target of targets) {
          const el = divs.current[target.id]
          if (!el) continue
          world.set(target.x, target.y, target.z)
          world.project(camera)
          const px = (world.x * w) / 2 + w / 2
          const py = (-world.y * h) / 2 + h / 2
          const onScreen = world.z > -1 && world.z < 1
          el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`
          el.style.display = onScreen ? 'block' : 'none'
        }
      }
      raf = requestAnimationFrame(tick)
    }

    tick()
    return () => cancelAnimationFrame(raf)
  }, [targets])

  return (
    <div className="pointer-events-none absolute inset-0 z-[6] overflow-hidden">
      {targets.map((target) => (
        <div
          key={target.id}
          ref={(el) => {
            divs.current[target.id] = el
          }}
          className="area-label"
          style={{ position: 'absolute', top: 0, left: 0, display: 'none' }}
        >
          {target.name}
        </div>
      ))}
    </div>
  )
}