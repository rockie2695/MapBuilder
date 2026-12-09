import { useEffect, useMemo } from 'react'
import { Line } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import type { River } from '../map/types'
import { buildPath, ribbonGeometry } from '../map/geometry'
import { worldHeight } from '../map/terrain'
import { useEditor } from '../store/editor'

export function RiverLayer() {
  const rivers = useEditor((s) => s.doc.rivers)
  const selection = useEditor((s) => s.selection)

  return (
    <group>
      {rivers.map((river) => (
        <RiverView
          key={river.id}
          river={river}
          selected={selection?.type === 'river' && selection.id === river.id}
        />
      ))}
    </group>
  )
}

function RiverView({ river, selected }: { river: River; selected: boolean }) {
  const pointsKey = JSON.stringify(river.points)
  const world = useEditor((s) => s.doc.world)

  const height = useMemo(() => worldHeight(world), [world])

  const path = useMemo(
    () => buildPath(river.points, river.smooth).map((p) => p.setY(height(p.x, p.z))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pointsKey, river.smooth, height],
  )

  // `height` drapes every ribbon vertex onto the terrain so rivers stay on the
  // surface when the relief slider is raised.
  const bank = useMemo(
    () => ribbonGeometry(path, river.width + 12, 0.9, height),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [path, river.width, height],
  )
  const water = useMemo(
    () => ribbonGeometry(path, river.width, 1.2, height),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [path, river.width, height],
  )
  const hit = useMemo(
    () => ribbonGeometry(path, Math.max(river.width + 30, 56), 1.5, height),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [path, river.width, height],
  )

  useEffect(() => () => bank.dispose(), [bank])
  useEffect(() => () => water.dispose(), [water])
  useEffect(() => () => hit.dispose(), [hit])

  const bankColor = useMemo(() => {
    const c = new THREE.Color(river.color)
    c.multiplyScalar(0.42)
    return `#${c.getHexString()}`
  }, [river.color])

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return
    const store = useEditor.getState()
    if (store.tool !== 'select') return
    e.stopPropagation()
    store.setSelection({ type: 'river', id: river.id })
    if (e.shiftKey) store.insertRiverPointAt(river.id, { x: e.point.x, z: e.point.z })
  }

  // Prevent the ground from clearing the selection when clicking the river.
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    const store = useEditor.getState()
    if (store.tool === 'select') {
      e.stopPropagation()
      if (e.delta <= 4) store.setSelection({ type: 'river', id: river.id })
    } else if (store.tool === 'road') {
      e.stopPropagation()
    }
  }

  return (
    <group>
      <mesh geometry={bank} receiveShadow renderOrder={2}>
        <meshStandardMaterial
          color={bankColor}
          roughness={0.95}
          side={THREE.DoubleSide}
          transparent
          opacity={Math.min(1, river.opacity + 0.15)}
          depthWrite={false}
        />
      </mesh>
      <mesh geometry={water} renderOrder={3}>
        <meshStandardMaterial
          color={river.color}
          roughness={0.22}
          metalness={0.08}
          transparent
          opacity={river.opacity}
          side={THREE.DoubleSide}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>
      <mesh geometry={hit} onPointerDown={onPointerDown} onClick={onClick} renderOrder={3}>
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} side={THREE.DoubleSide} />
      </mesh>

      {selected && (
        <Line
          points={path.map((p) => [p.x, p.y + 2.6, p.z] as [number, number, number])}
          color="#58c4e3"
          lineWidth={2}
          transparent
          opacity={0.9}
          renderOrder={4}
        />
      )}
    </group>
  )
}
