import { useEffect, useMemo } from 'react'
import { Line } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { createParchmentTexture } from '../map/textures'
import { useEditor } from '../store/editor'
import { reliefHeight } from '../map/terrain'
import type { MapDoc } from '../map/types'
import { SEASON_TINT } from '../map/season'

/** Frame border points sampled along each edge so the outline rides the hills. */
function framePoints(r: number, world: Parameters<typeof reliefHeight>[2]): [number, number, number][] {
  const corners: [number, number][] = [
    [-r, -r], [r, -r], [r, r], [-r, r], [-r, -r],
  ]
  const pts: [number, number, number][] = []
  for (let i = 1; i < corners.length; i++) {
    const [ax, az] = corners[i - 1]
    const [bx, bz] = corners[i]
    const steps = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 120))
    for (let s = i === 1 ? 0 : 1; s <= steps; s++) {
      const x = ax + ((bx - ax) * s) / steps
      const z = az + ((bz - az) * s) / steps
      pts.push([x, reliefHeight(x, z, world) + 1.2, z])
    }
  }
  return pts
}

/** Flat XZ grid built from simple lines, so it never interferes with picking. */
function GroundGrid({ world }: { world: MapDoc['world'] }) {
  const geometry = useMemo(() => {
    const size = world.size
    const step = world.grid
    const positions: number[] = []
    const colors: number[] = []
    const half = size / 2
    const section = Math.max(step * 5, step)
    const cellColor = new THREE.Color('#a08a63')
    const majorColor = new THREE.Color('#7d6746')
    // Sample along each grid line so lines follow the hills instead of
    // tunnelling straight through them.
    const samples = Math.max(4, Math.ceil(size / Math.max(60, step)))
    for (let v = -half; v <= half; v += step) {
      const isMajor = Math.abs(v % section) < 0.001
      const color = isMajor ? majorColor : cellColor
      let pz = -half
      let hV = reliefHeight(v, pz, world)
      let px = -half
      let hH = reliefHeight(px, v, world)
      for (let s = 1; s <= samples; s++) {
        const t = -half + (size * s) / samples
        const nV = reliefHeight(v, t, world)
        const nH = reliefHeight(t, v, world)
        positions.push(v, hV, pz, v, nV, t)
        positions.push(px, hH, v, t, nH, v)
        for (let k = 0; k < 8; k++) colors.push(color.r, color.g, color.b)
        pz = t
        hV = nV
        px = t
        hH = nH
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    return geo
  }, [world])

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
    // 256 segments keeps the rendered mesh close enough to the analytic
    // reliefHeight that draped roads/rivers (lift ≈ 2) never clip through it.
    const geo = new THREE.PlaneGeometry(span, span, 256, 256)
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

  const outer = useMemo<[number, number, number][]>(() => framePoints(half, world), [half, world])
  const inner = useMemo<[number, number, number][]>(
    () => framePoints(Math.max(10, half - inset), world),
    [half, inset, world],
  )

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
    } else if (store.tool === 'terrain') {
      store.addPeak({ x: e.point.x, z: e.point.z })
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
      <GroundGrid world={world} />
      <mesh geometry={terrainGeo} receiveShadow onClick={onClick} onDoubleClick={onDoubleClick}>
        <meshStandardMaterial map={texture} vertexColors roughness={0.96} metalness={0} />
      </mesh>

      <Line points={outer} color="#6d5330" lineWidth={3} transparent opacity={0.85} />
      <Line points={inner} color="#6d5330" lineWidth={1} transparent opacity={0.45} />
    </group>
  )
}
