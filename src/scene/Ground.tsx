import { useEffect, useMemo } from 'react'
import { Line } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { createParchmentTexture } from '../map/textures'
import { useEditor } from '../store/editor'
import { reliefHeight } from '../map/terrain'
import { SEASON_TINT } from '../map/season'

/** Flat XZ grid built from simple lines, so it never interferes with picking. */
function GroundGrid({ size, step }: { size: number; step: number }) {
  const geometry = useMemo(() => {
    const positions: number[] = []
    const colors: number[] = []
    const half = size / 2
    const section = Math.max(step * 5, step)
    const cellColor = new THREE.Color('#a08a63')
    const majorColor = new THREE.Color('#7d6746')
    const world = useEditor.getState().doc.world
    for (let v = -half; v <= half; v += step) {
      const isMajor = Math.abs(v % section) < 0.001
      const color = isMajor ? majorColor : cellColor
      const hA = reliefHeight(v, -half, world)
      const hB = reliefHeight(v, half, world)
      const hC = reliefHeight(-half, v, world)
      const hD = reliefHeight(half, v, world)
      positions.push(v, hA, -half, v, hB, half)
      positions.push(-half, hC, v, half, hD, v)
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

  /* Terrain-displaced parchment surface with height-tinted vertex colors. */
  const season = useEditor((s) => s.season)
  const terrainGeo = useMemo(() => {
    const span = Math.max(16000, world.size * 2)
    const geo = new THREE.PlaneGeometry(span, span, 192, 192)
    geo.rotateX(-Math.PI / 2)
    const pos = geo.attributes.position
    const colors: number[] = []
    const st = SEASON_TINT[season]
    const low = new THREE.Color(st.ground[0])
    const high = new THREE.Color(st.ground[1])
    const peak = new THREE.Color(st.ground[2])
    const tint = new THREE.Color()
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const h = reliefHeight(x, z, world)
      pos.setY(i, h)
      const t = Math.min(1, h / Math.max(1, world.relief ?? 0))
      if (t > 0.72) tint.copy(high).lerp(peak, (t - 0.72) / 0.28)
      else tint.copy(low).lerp(high, t / 0.72)
      colors.push(tint.r, tint.g, tint.b)
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geo.computeVertexNormals()
    return geo
  }, [world, season])

  useEffect(() => () => terrainGeo.dispose(), [terrainGeo])

  const outer = useMemo<[number, number, number][]>(() => {
    const lift = (x: number, z: number): [number, number, number] => [
      x,
      reliefHeight(x, z, world) + 0.42,
      z,
    ]
    return [lift(-half, -half), lift(half, -half), lift(half, half), lift(-half, half), lift(-half, -half)]
  }, [half, world])

  const inner = useMemo<[number, number, number][]>(() => {
    const r = Math.max(10, half - inset)
    const lift = (x: number, z: number): [number, number, number] => [
      x,
      reliefHeight(x, z, world) + 0.42,
      z,
    ]
    return [lift(-r, -r), lift(r, -r), lift(r, r), lift(-r, r), lift(-r, -r)]
  }, [half, inset, world])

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
      <mesh geometry={terrainGeo} receiveShadow onClick={onClick} onDoubleClick={onDoubleClick}>
        <meshStandardMaterial map={texture} vertexColors roughness={0.96} metalness={0} />
      </mesh>

      <Line points={outer} color="#6d5330" lineWidth={3} transparent opacity={0.85} />
      <Line points={inner} color="#6d5330" lineWidth={1} transparent opacity={0.45} />
    </group>
  )
}
