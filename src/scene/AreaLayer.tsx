import { useEffect, useMemo } from 'react'
import { Line } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import type { Area, AreaKind } from '../map/types'
import { shapeGeometryFromPolygon } from '../map/geometry'
import { useEditor } from '../store/editor'
import { Forest, Grass, Mountain } from './Vegetation'

const BORDER: Record<AreaKind, string> = {
  forest: '#2b4730',
  mountain: '#5a4a38',
  water: '#2f5d78',
  desert: '#8a6d3b',
  grass: '#5d6b35',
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

  const geometry = useMemo(
    () => shapeGeometryFromPolygon(area.polygon, area.holes),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [polyKey, holesKey],
  )
  useEffect(() => () => geometry.dispose(), [geometry])

  const border = useMemo<[number, number, number][]>(() => {
    const pts: [number, number, number][] = area.polygon.map((p) => [p.x, 0.9, p.z])
    if (area.polygon.length) {
      const first = area.polygon[0]
      pts.push([first.x, 0.9, first.z])
    }
    return pts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [polyKey])

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return
    const store = useEditor.getState()
    if (store.tool !== 'select') return
    e.stopPropagation()
    store.setSelection({ type: 'area', id: area.id })
  }

  return (
    <group>
      <mesh geometry={geometry} position={[0, 0.5, 0]} renderOrder={1} onPointerDown={onPointerDown}>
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
        color={selected ? '#ffb703' : BORDER[area.kind]}
        lineWidth={selected ? 2.6 : 1.6}
        transparent
        opacity={selected ? 1 : 0.75}
        renderOrder={2}
      />

      {area.kind === 'forest' && <Forest area={area} />}
      {area.kind === 'mountain' && <Mountain area={area} />}
      {area.kind === 'grass' && <Grass area={area} />}
    </group>
  )
}
