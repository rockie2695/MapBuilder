import { useEffect, useMemo } from 'react'
import { Line } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import type { Area, AreaKind } from '../map/types'
import {
  areaHoleOutlines,
  areaOutline,
  drapeGeometry,
  polygonCentroid,
  shapeGeometryFromPolygon,
  subdividePolyline,
} from '../map/geometry'
import { worldHeight } from '../map/terrain'
import { useEditor } from '../store/editor'
import { Forest, Grass, Mountain } from './Vegetation'
import { Farm } from './Farm'
import { PROBE } from './probe'
import { SEA_UV_UNIT, seaNormalScale, seaWaterGlint, seaWaterNormal } from './water'

/** Fill lift above the terrain; clears the mesh/analytic interpolation gap. */
const FILL_LIFT = 1.8
const BORDER_LIFT = 2.4

/** Drape target edge length, derived from the grid so dense maps stay smooth. */
function drapeEdge(grid: number): number {
  return Math.min(160, Math.max(60, grid))
}

const BORDER: Record<AreaKind, string> = {
  forest: '#2b4730',
  mountain: '#5a4a38',
  water: '#2f5d78',
  desert: '#8a6d3b',
  grass: '#5d6b35',
  farm: '#7a6533',
  territory: '#a4473f',
}

/**
 * Fixed draw order for the translucent fills: terrain first, water above it,
 * political territories last. Without this the browser's depth sort makes
 * overlapping regions flicker frame to frame.
 */
const FILL_ORDER: Record<AreaKind, number> = {
  forest: 10,
  mountain: 10,
  grass: 10,
  farm: 10,
  desert: 10,
  water: 20,
  territory: 30,
}

export function AreaLayer({ showVegetation = true }: { showVegetation?: boolean }) {
  const areas = useEditor((s) => s.doc.areas)
  const selection = useEditor((s) => s.selection)

  return (
    <group>
      {areas.map((area) => (
        <AreaView
          key={area.id}
          area={area}
          showVegetation={showVegetation}
          selected={selection?.type === 'area' && selection.id === area.id}
        />
      ))}
    </group>
  )
}

function AreaView({
  area,
  selected,
  showVegetation,
}: {
  area: Area
  selected: boolean
  showVegetation: boolean
}) {
  const polyKey = JSON.stringify(area.polygon)
  const holesKey = JSON.stringify(area.holes)
  const world = useEditor((s) => s.doc.world)

  const geometry = useMemo(
    () => {
      const flat = shapeGeometryFromPolygon(areaOutline(area), areaHoleOutlines(area))
      const geo = drapeGeometry(flat, worldHeight(world), FILL_LIFT, drapeEdge(world.grid))
      flat.dispose()
      if (area.kind === 'water') {
        // World-space UVs for the animated ripple normal map. drapeGeometry
        // drops the ShapeGeometry UVs, and a shared world scale keeps every
        // sea/lake on the same physical ripple size.
        const pos = geo.getAttribute('position')
        const uv = new Float32Array(pos.count * 2)
        for (let i = 0; i < pos.count; i++) {
          uv[i * 2] = pos.getX(i) / SEA_UV_UNIT
          uv[i * 2 + 1] = pos.getZ(i) / SEA_UV_UNIT
        }
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
      }
      return geo
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [polyKey, holesKey, area.rounded, area.kind, world],
  )
  useEffect(() => () => geometry.dispose(), [geometry])

  const border = useMemo<[number, number, number][]>(() => {
    const outline = subdividePolyline(areaOutline(area), drapeEdge(world.grid))
    const height = worldHeight(world)
    const pts: [number, number, number][] = outline.map((p) => [p.x, height(p.x, p.z) + BORDER_LIFT, p.z])
    if (outline.length) {
      const first = outline[0]
      pts.push([first.x, height(first.x, first.z) + BORDER_LIFT, first.z])
    }
    return pts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [polyKey, area.rounded, world])

  const innerBorder = useMemo<[number, number, number][]>(() => {
    if (area.kind !== 'territory') return []
    const outline = areaOutline(area)
    if (outline.length < 3) return []
    const center = polygonCentroid(outline)
    const height = worldHeight(world)
    const pts = subdividePolyline(outline, drapeEdge(world.grid)).map<[number, number, number]>((p) => [
      center.x + (p.x - center.x) * 0.968,
      height(center.x + (p.x - center.x) * 0.968, center.z + (p.z - center.z) * 0.968) + BORDER_LIFT + 0.2,
      center.z + (p.z - center.z) * 0.968,
    ])
    pts.push(pts[0])
    return pts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [polyKey, area.rounded, area.kind, world])

  const borderColor = area.kind === 'territory' ? area.color : BORDER[area.kind]

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return
    const store = useEditor.getState()
    // While a march is armed, every click picks the destination on the ground.
    if (store.marchLeaderId) return
    if (store.tool !== 'select') return
    e.stopPropagation()
    store.setSelection({ type: 'area', id: area.id })
  }

  // Keep clicks that land on the fill from clearing the selection via the ground.
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    const store = useEditor.getState()
    if (store.marchLeaderId) return
    if (store.tool === 'select') {
      e.stopPropagation()
      if (e.delta <= 4) store.setSelection({ type: 'area', id: area.id })
    } else if (store.tool === 'road') {
      e.stopPropagation()
    }
  }

  return (
    <>
      <group>
        <mesh geometry={geometry} renderOrder={FILL_ORDER[area.kind]} onPointerDown={onPointerDown} onClick={onClick}>
          <meshStandardMaterial
            color={area.color}
            roughness={area.kind === 'water' ? 0.18 : 0.95}
            metalness={area.kind === 'water' ? 0.08 : 0}
            normalMap={area.kind === 'water' ? seaWaterNormal : undefined}
            normalScale={area.kind === 'water' ? seaNormalScale : undefined}
            emissive={area.kind === 'water' ? '#bfe3ff' : undefined}
            emissiveMap={area.kind === 'water' ? seaWaterGlint : undefined}
            emissiveIntensity={area.kind === 'water' ? 0.15 : 0}
            transparent
            opacity={area.opacity}
            depthWrite={false}
            side={2}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>

      <Line
        points={border}
        color={selected ? '#ffb703' : borderColor}
        lineWidth={selected ? 2.6 : area.kind === 'territory' ? 2.4 : 1.6}
        transparent
        opacity={selected ? 1 : area.kind === 'territory' ? 0.95 : 0.75}
        renderOrder={FILL_ORDER[area.kind] + 1}
      />

      {innerBorder.length > 0 && (
        <Line
          points={innerBorder}
          color={selected ? '#ffe7a3' : borderColor}
          lineWidth={1.2}
          dashed
          dashSize={30}
          gapSize={20}
          transparent
          opacity={0.75}
          renderOrder={FILL_ORDER[area.kind] + 1}
        />
      )}

      {showVegetation && !PROBE.has('noveg') && (
        <>
          {area.kind === 'farm' && <Farm area={area} />}
          {area.kind === 'forest' && <Forest area={area} />}
          {area.kind === 'mountain' && <Mountain area={area} />}
          {area.kind === 'grass' && <Grass area={area} />}
        </>
      )}
      </group>
    </>
  )
}
