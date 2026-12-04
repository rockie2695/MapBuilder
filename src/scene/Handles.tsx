import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import type { Vec2 } from '../map/types'
import { reliefHeight } from '../map/terrain'
import { useEditor } from '../store/editor'
import { beginDragTarget } from './dragState'

export function Handles() {
  const selection = useEditor((s) => s.selection)
  const roads = useEditor((s) => s.doc.roads)
  const rivers = useEditor((s) => s.doc.rivers)
  const areas = useEditor((s) => s.doc.areas)
  const active = useEditor((s) => s.activeHandle)

  if (!selection) return null

  if (selection.type === 'road') {
    const road = roads.find((r) => r.id === selection.id)
    if (!road || !road.via.length) return null
    return (
      <group>
        {road.via.map((point, index) => (
          <Handle
            key={`${road.id}-${index}`}
            position={point}
            color="#ffb703"
            activeHandle={active?.kind === 'via' && active.id === road.id && active.index === index}
            onDown={() => {
              const store = useEditor.getState()
              store.setActiveHandle({ kind: 'via', id: road.id, index })
              beginDragTarget({ kind: 'via', roadId: road.id, index })
            }}
          />
        ))}
      </group>
    )
  }

  if (selection.type === 'river') {
    const river = rivers.find((r) => r.id === selection.id)
    if (!river) return null
    return (
      <group>
        {river.points.map((point, index) => (
          <Handle
            key={`${river.id}-${index}`}
            position={point}
            color="#58c4e3"
            activeHandle={
              active?.kind === 'riverPoint' && active.id === river.id && active.index === index
            }
            onDown={() => {
              const store = useEditor.getState()
              store.setActiveHandle({ kind: 'riverPoint', id: river.id, index })
              beginDragTarget({ kind: 'riverPoint', riverId: river.id, index })
            }}
          />
        ))}
      </group>
    )
  }

  if (selection.type === 'area') {
    const area = areas.find((a) => a.id === selection.id)
    if (!area) return null
    return (
      <group>
        {area.polygon.map((point, index) => (
          <Handle
            key={`${area.id}-${index}`}
            position={point}
            color="#67d5e0"
            activeHandle={active?.kind === 'vertex' && active.id === area.id && active.index === index}
            onDown={() => {
              const store = useEditor.getState()
              store.setActiveHandle({ kind: 'vertex', id: area.id, index })
              beginDragTarget({ kind: 'vertex', areaId: area.id, index })
            }}
          />
        ))}
      </group>
    )
  }

  return null
}

function Handle({
  position,
  color,
  activeHandle,
  onDown,
}: {
  position: Vec2
  color: string
  activeHandle: boolean
  onDown: () => void
}) {
  const group = useRef<THREE.Group>(null)
  const world = useEditor((s) => s.doc.world)

  useFrame(({ camera }) => {
    const node = group.current
    if (!node) return
    const distance = camera.position.distanceTo(node.position)
    node.scale.setScalar(THREE.MathUtils.clamp(distance / 1200, 0.5, 5))
  })

  const handleDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return
    e.stopPropagation()
    onDown()
  }

  return (
    <group ref={group} position={[position.x, reliefHeight(position.x, position.z, world), position.z]}>
      <mesh position={[0, 22, 0]} onPointerDown={handleDown} castShadow>
        <sphereGeometry args={[16, 16, 16]} />
        <meshStandardMaterial
          color={activeHandle ? '#fff3b0' : color}
          emissive="#5c3d00"
          emissiveIntensity={0.5}
          roughness={0.3}
          metalness={0.15}
        />
      </mesh>
      <mesh position={[0, 22, 0]}>
        <sphereGeometry args={[26, 10, 10]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
    </group>
  )
}
