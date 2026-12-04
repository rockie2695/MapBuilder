import { useEffect, useMemo } from 'react'
import { Line } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { createParchmentTexture } from '../map/textures'
import { useEditor } from '../store/editor'

/** Flat XZ grid built from simple lines, so it never interferes with picking. */
function GroundGrid({ size, step }: { size: number; step: number }) {
  const geometry = useMemo(() => {
    const positions: number[] = []
    const colors: number[] = []
    const half = size / 2
    const section = Math.max(step * 5, step)
    const cellColor = new THREE.Color('#a08a63')
    const majorColor = new THREE.Color('#7d6746')
    for (let v = -half; v <= half; v += step) {
      const isMajor = Math.abs(v % section) < 0.001
      const color = isMajor ? majorColor : cellColor
      positions.push(v, 0, -half, v, 0, half)
      positions.push(-half, 0, v, half, 0, v)
      for (let k = 0; k < 4; k++) colors.push(color.r, color.g, color.b)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    return geo
  }, [size, step])

  useEffect(() => () => geometry.dispose(), [geometry])

  return (
    <lineSegments geometry={geometry} position={[0, 0.3, 0]} renderOrder={0}>
      <lineBasicMaterial vertexColors transparent opacity={0.55} depthWrite={false} />
    </lineSegments>
  )
}

export function Ground() {
  const world = useEditor((s) => s.doc.world)
  const texture = useMemo(() => createParchmentTexture(4), [])
  useEffect(() => () => texture.dispose(), [texture])

  const half = world.size / 2
  const inset = Math.max(4, world.grid / 10)

  const outer = useMemo<[number, number, number][]>(() => {
    return [
      [-half, 0.42, -half],
      [half, 0.42, -half],
      [half, 0.42, half],
      [-half, 0.42, half],
      [-half, 0.42, -half],
    ]
  }, [half])

  const inner = useMemo<[number, number, number][]>(() => {
    const r = Math.max(10, half - inset)
    return [
      [-r, 0.42, -r],
      [r, 0.42, -r],
      [r, 0.42, r],
      [-r, 0.42, r],
      [-r, 0.42, -r],
    ]
  }, [half, inset])

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.button !== 0 || e.delta > 4) return
    const store = useEditor.getState()
    if (store.tool === 'select') {
      store.setSelection(null)
    } else if (store.tool === 'city') {
      store.addCity({ x: e.point.x, z: e.point.z })
    } else if (store.tool === 'area') {
      store.addDraftPoint({ x: e.point.x, z: e.point.z })
    } else if (store.tool === 'river') {
      store.addRiverPoint({ x: e.point.x, z: e.point.z })
    } else if (store.tool === 'road') {
      store.roadClickGround({ x: e.point.x, z: e.point.z })
    }
  }

  const onDoubleClick = () => {
    const store = useEditor.getState()
    if (store.tool === 'area' && store.draft && store.draft.length >= 3) {
      store.closeDraft()
    } else if (store.tool === 'river' && store.riverDraft && store.riverDraft.length >= 2) {
      store.closeRiverDraft()
    }
  }

  return (
    <group>
      <GroundGrid size={world.size} step={world.grid} />
      <mesh
        rotation-x={-Math.PI / 2}
        position={[0, 0, 0]}
        receiveShadow
        onClick={onClick}
        onDoubleClick={onDoubleClick}
      >
        <planeGeometry args={[16000, 16000]} />
        <meshStandardMaterial map={texture} color="#ffffff" roughness={0.96} metalness={0} />
      </mesh>

      <Line points={outer} color="#6d5330" lineWidth={3} transparent opacity={0.85} />
      <Line points={inner} color="#6d5330" lineWidth={1} transparent opacity={0.45} />
    </group>
  )
}
