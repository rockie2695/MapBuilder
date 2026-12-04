import { useEffect, useMemo } from 'react'
import { Line } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import type { Area, AreaKind } from '../map/types'
import { areaHoleOutlines, areaOutline, polygonCentroid, shapeGeometryFromPolygon } from '../map/geometry'
import { worldHeight } from '../map/terrain'
import { useEditor } from '../store/editor'
import { Forest, Grass, Mountain } from './Vegetation'
import { Farm } from './Farm'

const BORDER: Record<AreaKind, string> = {
  forest: '#2b4730',
  mountain: '#5a4a38',
  water: '#2f5d78',
  desert: '#8a6d3b',
  grass: '#5d6b35',
  farm: '#7a6533',
  territory: '#a4473f',
}

export function AreaLayer() {
  const areas = useEditor((s) => s.doc.areas)
  const selection = useEditor((s) => s.selection)

  return (
    <group>
      {areas.map((area) => (
        <AreaView
          key={area.id}
          area={area}
          selected={selection?.type === 'area' && selection.id === area.id}
        />
      ))}
    </group>
  )
}

function AreaView({ area, selected }: { area: Area; selected: boolean }) {
  const polyKey = JSON.stringify(area.polygon)
  const holesKey = JSON.stringify(area.holes)
  const world = useEditor((s) => s.doc.world)

  const geometry = useMemo(
    () => {
      const geo = shapeGeometryFromPolygon(areaOutline(area), areaHoleOutlines(area))
      const height = worldHeight(world)
      const pos = geo.attributes.position
      for (let i = 0; i < pos.count; i++) {
        pos.setY(i, pos.getY(i) + height(pos.getX(i), pos.getZ(i)))
      }
      geo.computeVertexNormals()
      return geo
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [polyKey, holesKey, area.rounded, world],
  )
  useEffect(() => () => geometry.dispose(), [geometry])

  const border = useMemo<[number, number, number][]>(() => {
    const outline = areaOutline(area)
    const height = worldHeight(world)
    const pts: [number, number, number][] = outline.map((p) => [p.x, height(p.x, p.z) + 0.9, p.z])
    if (outline.length) {
      const first = outline[0]
      pts.push([first.x, height(first.x, first.z) + 0.9, first.z])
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
    const pts = outline.map<[number, number, number]>((p) => [
      center.x + (p.x - center.x) * 0.968,
      height(center.x + (p.x - center.x) * 0.968, center.z + (p.z - center.z) * 0.968) + 1.05,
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
    if (store.tool !== 'select') return
    e.stopPropagation()
    store.setSelection({ type: 'area', id: area.id })
  }

  // Keep clicks that land on the fill from clearing the selection via the ground.
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    const store = useEditor.getState()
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
        <mesh geometry={geometry} position={[0, 0.5, 0]} renderOrder={1} onPointerDown={onPointerDown} onClick={onClick}>
          <meshStandardMaterial
            color={area.color}
            roughness={area.kind === 'water' ? 0.25 : 0.95}
            metalness={area.kind === 'water' ? 0.05 : 0}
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
        renderOrder={2}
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
          renderOrder={2}
        />
      )}

      {area.kind === 'farm' && <Farm area={area} />}
      {area.kind === 'forest' && <Forest area={area} />}
      {area.kind === 'mountain' && <Mountain area={area} />}
      {area.kind === 'grass' && <Grass area={area} />}
      </group>
    </>
  )
}
