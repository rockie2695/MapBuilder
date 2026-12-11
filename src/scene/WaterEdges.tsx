import { useEffect, useMemo } from 'react'
import { Line } from '@react-three/drei'
import * as THREE from 'three'
import type { Area, MapDoc, Vec2 } from '../map/types'
import {
  areaHoleOutlines,
  areaOutline,
  insetPolygon,
  subdividePolyline,
} from '../map/geometry'
import { worldHeight } from '../map/terrain'
import { useEditor } from '../store/editor'

/**
 * Coastal shallows for seas and lakes: a translucent band tapering from the
 * waterline inward, plus a thin surf line. Everything is derived from the
 * stored water polygon, so imports and old saves need no new data.
 */

const BAND_LIFT = 2.2
const FOAM_LIFT = 2.4

/** Waterline colour the shallows fade toward (kept close to the sea tint). */
const SHALLOW = new THREE.Color('#bfe4ef')

function drapeEdge(grid: number): number {
  return Math.min(160, Math.max(60, grid))
}

function lerp(a: Vec2, b: Vec2, t: number): Vec2 {
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }
}

/**
 * Triangle-strip band between two matching rings (same length and order),
 * with the height sampled per vertex and alpha interpolated across the band.
 * Vertex alpha needs a 4-component colour attribute plus transparent material.
 */
function shoreBand(
  outer: Vec2[],
  inner: Vec2[],
  height: (x: number, z: number) => number,
  maxEdge: number,
  outerAlpha: number,
  innerAlpha: number,
  base: THREE.Color,
): THREE.BufferGeometry | null {
  const n = Math.min(outer.length, inner.length)
  if (n < 3) return null
  const positions: number[] = []
  const colors: number[] = []

  const push = (p: Vec2, alpha: number) => {
    positions.push(p.x, height(p.x, p.z) + BAND_LIFT, p.z)
    colors.push(base.r, base.g, base.b, alpha)
  }

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const oa = outer[i]
    const ob = outer[j]
    const ia = inner[i]
    const ib = inner[j]
    const len = Math.hypot(ob.x - oa.x, ob.z - oa.z)
    const steps = Math.max(1, Math.min(24, Math.ceil(len / maxEdge)))
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps
      const t1 = (s + 1) / steps
      const o0 = lerp(oa, ob, t0)
      const o1 = lerp(oa, ob, t1)
      const i0 = lerp(ia, ib, t0)
      const i1 = lerp(ia, ib, t1)
      push(o0, outerAlpha)
      push(o1, outerAlpha)
      push(i1, innerAlpha)
      push(i0, innerAlpha)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  geo.computeVertexNormals()
  return geo
}

export function WaterEdges() {
  const areas = useEditor((s) => s.doc.areas)
  const world = useEditor((s) => s.doc.world)
  return (
    <group>
      {areas
        .filter((area) => area.kind === 'water')
        .map((area) => (
          <Shore key={area.id} area={area} world={world} />
        ))}
    </group>
  )
}

function Shore({ area, world }: { area: Area; world: MapDoc['world'] }) {
  const polyKey = JSON.stringify(area.polygon)
  const holesKey = JSON.stringify(area.holes)
  const base = useMemo(() => new THREE.Color(area.color).lerp(SHALLOW, 0.55), [area.color])

  const bands = useMemo(() => {
    const outline = areaOutline(area)
    const holes = areaHoleOutlines(area)
    const height = worldHeight(world)
    const edge = drapeEdge(world.grid)
    const out: THREE.BufferGeometry[] = []
    // Wide, soft band...
    const wide = shoreBand(
      outline,
      insetPolygon(outline, 118),
      height,
      edge,
      0.3,
      0.0,
      base,
    )
    if (wide) out.push(wide)
    // ...and a brighter rim that reads as the breaking waterline.
    const rim = shoreBand(
      outline,
      insetPolygon(outline, 34),
      height,
      edge,
      0.42,
      0.06,
      base,
    )
    if (rim) out.push(rim)
    // Islands: band on the water side of each hole (expand the hole).
    for (const hole of holes) {
      const ring = shoreBand(insetPolygon(hole, -46), hole, height, edge, 0.26, 0.0, base)
      if (ring) out.push(ring)
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [polyKey, holesKey, area.rounded, area.color, world, base])

  useEffect(() => () => bands.forEach((band) => band.dispose()), [bands])

  const foam = useMemo(() => {
    const outline = areaOutline(area)
    const holes = areaHoleOutlines(area)
    const height = worldHeight(world)
    const edge = drapeEdge(world.grid)
    const paths: [number, number, number][][] = []
    const ring = (pts: Vec2[], offset: number) => {
      const inset = insetPolygon(pts, offset)
      if (inset.length < 3) return
      const draped = subdividePolyline(inset, edge).map<[number, number, number]>((p) => [
        p.x,
        height(p.x, p.z) + FOAM_LIFT,
        p.z,
      ])
      if (draped.length) {
        const first = draped[0]
        draped.push([first[0], first[1], first[2]])
        paths.push(draped)
      }
    }
    ring(outline, 6)
    holes.forEach((hole) => ring(hole, -6))
    return paths
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [polyKey, holesKey, area.rounded, world])

  return (
    <group>
      {bands.map((geo, i) => (
        <mesh key={i} geometry={geo} renderOrder={20 + (i + 1) * 0.2} raycast={() => null}>
          <meshStandardMaterial
            vertexColors
            transparent
            roughness={0.2}
            metalness={0.05}
            emissive={base}
            emissiveIntensity={0.05}
            depthWrite={false}
            side={THREE.DoubleSide}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
      ))}
      {foam.map((points, i) => (
        <Line
          key={i}
          points={points}
          color="#e2f3f7"
          lineWidth={1.05}
          transparent
          opacity={0.24}
          depthWrite={false}
          renderOrder={22}
        />
      ))}
    </group>
  )
}
