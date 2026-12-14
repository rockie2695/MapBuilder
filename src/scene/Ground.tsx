import { useEffect, useMemo } from 'react'
import { Line } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { createParchmentTexture } from '../map/textures'
import { useEditor } from '../store/editor'
import { reliefHeight } from '../map/terrain'
import type { MapDoc } from '../map/types'
import { SEASON_TINT } from '../map/season'
import { valueNoise2 } from '../map/util'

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

  /* Terrain-displaced parchment surface with height, slope and patch tinting. */
  const season = useEditor((s) => s.season)
  const terrainGeo = useMemo(() => {
    const span = Math.max(16000, world.size * 2)
    // 256 segments keeps the rendered mesh close enough to the analytic
    // reliefHeight that draped roads/rivers (lift ≈ 2) never clip through it.
    const geo = new THREE.PlaneGeometry(span, span, 256, 256)
    geo.rotateX(-Math.PI / 2)
    const pos = geo.attributes.position
    const st = SEASON_TINT[season]
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, reliefHeight(pos.getX(i), pos.getZ(i), world))
    }
    geo.computeVertexNormals()
    const normal = geo.attributes.normal

    const low = new THREE.Color(st.ground[0])
    const high = new THREE.Color(st.ground[1])
    const peak = new THREE.Color(st.ground[2])
    // Low, flat ground leans slightly green; steep faces show bare rock.
    const green = new THREE.Color(
      season === 'winter' ? '#8f9078' : season === 'autumn' ? '#8b8a52' : '#7d8a55',
    )
    const rock = new THREE.Color(season === 'winter' ? '#9c958a' : '#83705a')
    const tint = new THREE.Color()
    const seed = world.seed ?? 1
    const relief = Math.max(1, world.relief ?? 0)
    const colors = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const h = pos.getY(i)
      const t = Math.min(1, Math.max(0, h / relief))
      if (t > 0.72) tint.copy(high).lerp(peak, (t - 0.72) / 0.28)
      else tint.copy(low).lerp(high, t / 0.72)

      const ny = normal.getY(i)
      const steep = Math.min(1, Math.max(0, (1 - ny - 0.14) / 0.46))
      if (t < 0.3) tint.lerp(green, (1 - t / 0.3) * 0.22 * (1 - steep))
      tint.lerp(rock, steep * 0.58)

      // Two noise scales break up the flat wash without reading as blotches.
      const patch =
        (valueNoise2(x / 520, z / 520, seed) - 0.5) * 0.085 +
        (valueNoise2(x / 140, z / 140, seed + 31) - 0.5) * 0.035
      tint.offsetHSL(0, 0, patch)
      colors[i * 3] = tint.r
      colors[i * 3 + 1] = tint.g
      colors[i * 3 + 2] = tint.b
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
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
    if (store.marchLeaderId) {
      store.orderMarch(store.marchLeaderId, { x: e.point.x, z: e.point.z })
      return
    }
    if (store.tool === 'select') {
      store.setSelection(null)
    } else if (store.tool === 'city') {
      store.addCity({ x: e.point.x, z: e.point.z })
    } else if (store.tool === 'leader') {
      store.addLeader({ x: e.point.x, z: e.point.z })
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
