import { useEffect, useMemo } from 'react'
import { Line } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { createParchmentTexture } from '../map/textures'
import { useEditor } from '../store/editor'

/** Flat XZ grid built from simple lines, so it never interferes with picking. */
function GroundGrid({ size = 4000, step = 100, section = 500 }: { size?: number; step?: number; section?: number }) {
  const geometry = useMemo(() => {
    const positions: number[] = []
    const colors: number[] = []
    const half = size / 2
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
  }, [size, step, section])

  useEffect(() => () => geometry.dispose(), [geometry])

  return (
    <lineSegments geometry={geometry} position={[0, 0.3, 0]} renderOrder={0}>
      <lineBasicMaterial vertexColors transparent opacity={0.55} depthWrite={false} />
    </lineSegments>
  )
}

export function Ground() {
  const texture = useMemo(() => createParchmentTexture(4), [])
  useEffect(() => () => texture.dispose(), [texture])

  const outer = useMemo<[number, number, number][]>(() => {
    const r = 2000
    return [
      [-r, 0.42, -r],
      [r, 0.42, -r],
      [r, 0.42, r],
      [-r, 0.42, r],
      [-r, 0.42, -r],
    ]
  }, [])

  const inner = useMemo<[number, number, number][]>(() => {
    const r = 1958
    return [
      [-r, 0.42, -r],
      [r, 0.42, -r],
      [r, 0.42, r],
      [-r, 0.42, r],
      [-r, 0.42, -r],
    ]
  }, [])

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return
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
      store.setRoadStart(null)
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
      <GroundGrid />
      <mesh
        rotation-x={-Math.PI / 2}
        position={[0, 0, 0]}
        receiveShadow
        onPointerDown={onPointerDown}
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
