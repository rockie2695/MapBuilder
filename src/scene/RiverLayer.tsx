import { useEffect, useMemo } from 'react'
import { Line } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import type { River, Vec2 } from '../map/types'
import {
  areaHoleOutlines,
  areaOutline,
  buildPath,
  pointInArea,
  ribbonGeometry,
} from '../map/geometry'
import { worldHeight } from '../map/terrain'
import { useEditor } from '../store/editor'
import {
  RIVER_UV_UNIT,
  riverNormalScale,
  riverWaterGlint,
  riverWaterNormal,
  seaNormalScale,
  seaWaterGlint,
  seaWaterNormal,
  waterFade,
} from './water'

/** A water polygon reduced to the shapes used for mouth detection. */
interface WaterShape {
  outline: Vec2[]
  holes: Vec2[][]
  color: string
}

interface ConfluencePool {
  x: number
  z: number
  radius: number
  color: string
}

function pointSegmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x
  const dz = b.z - a.z
  const lenSq = dx * dx + dz * dz
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.z - a.z)
  let t = ((p.x - a.x) * dx + (p.z - a.z) * dz) / lenSq
  t = Math.max(0, Math.min(1, t))
  return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz))
}

/**
 * Find places where one river ends on another river (tributary junction) or two
 * river ends meet. The result is rendered as a soft pool so the ribbons blend
 * instead of butting together with square caps.
 */
function findConfluencePools(rivers: River[], waters: WaterShape[]): ConfluencePool[] {
  const pools: ConfluencePool[] = []
  const seen = new Set<string>()
  for (let i = 0; i < rivers.length; i++) {
    const a = rivers[i]
    if (a.points.length < 2) continue
    const ends = [a.points[0], a.points[a.points.length - 1]]
    for (const end of ends) {
      if (waters.some((w) => pointInArea(end, w.outline, w.holes))) continue
      for (let j = 0; j < rivers.length; j++) {
        if (i === j) continue
        const b = rivers[j]
        if (b.points.length < 2) continue
        const threshold = Math.max(56, (a.width + b.width) * 0.8)
        let hit: Vec2 | null = null
        for (const other of [b.points[0], b.points[b.points.length - 1]]) {
          if (Math.hypot(end.x - other.x, end.z - other.z) < threshold) {
            hit = { x: (end.x + other.x) / 2, z: (end.z + other.z) / 2 }
            break
          }
        }
        if (!hit) {
          for (let k = 0; k < b.points.length - 1; k++) {
            if (pointSegmentDistance(end, b.points[k], b.points[k + 1]) < threshold) {
              hit = end
              break
            }
          }
        }
        if (!hit) continue
        const key = `${Math.round(hit.x / 20)}:${Math.round(hit.z / 20)}`
        if (seen.has(key)) continue
        seen.add(key)
        pools.push({
          x: hit.x,
          z: hit.z,
          radius: Math.max(42, (a.width + b.width) * 0.9),
          color: a.color,
        })
      }
    }
  }
  return pools
}

export function RiverLayer() {
  const rivers = useEditor((s) => s.doc.rivers)
  const areas = useEditor((s) => s.doc.areas)
  const selection = useEditor((s) => s.selection)

  const waters = useMemo<WaterShape[]>(
    () =>
      areas
        .filter((area) => area.kind === 'water')
        .map((area) => ({
          outline: areaOutline(area),
          holes: areaHoleOutlines(area),
          color: area.color,
        })),
    [areas],
  )
  const pools = useMemo(() => findConfluencePools(rivers, waters), [rivers, waters])

  return (
    <group>
      {rivers.map((river) => (
        <RiverView
          key={river.id}
          river={river}
          waters={waters}
          selected={selection?.type === 'river' && selection.id === river.id}
        />
      ))}
      {pools.map((pool, i) => (
        <ConfluencePoolView key={i} pool={pool} />
      ))}
    </group>
  )
}

function ConfluencePoolView({ pool }: { pool: ConfluencePool }) {
  const world = useEditor((s) => s.doc.world)
  const y = useMemo(() => worldHeight(world)(pool.x, pool.z) + 1.45, [world, pool])
  return (
    <mesh
      position={[pool.x, y, pool.z]}
      rotation-x={-Math.PI / 2}
      renderOrder={3.3}
      raycast={() => null}
    >
      <circleGeometry args={[pool.radius, 22]} />
      <meshStandardMaterial
        color={pool.color}
        alphaMap={waterFade}
        normalMap={seaWaterNormal}
        normalScale={seaNormalScale}
        emissive="#bfe3ff"
        emissiveMap={seaWaterGlint}
        emissiveIntensity={0.1}
        roughness={0.18}
        metalness={0.08}
        transparent
        opacity={0.55}
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-2}
      />
    </mesh>
  )
}

function RiverView({
  river,
  waters,
  selected,
}: {
  river: River
  waters: WaterShape[]
  selected: boolean
}) {
  const pointsKey = JSON.stringify(river.points)
  const world = useEditor((s) => s.doc.world)

  const height = useMemo(() => worldHeight(world), [world])

  const path = useMemo(
    () => buildPath(river.points, river.smooth).map((p) => p.setY(height(p.x, p.z))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pointsKey, river.smooth, height],
  )

  const mouth = useMemo(() => {
    const n = river.points.length
    if (n < 1) return null
    const end = river.points[n - 1]
    const inside = waters.some((w) => pointInArea(end, w.outline, w.holes))
    if (!inside) return null
    const prev = river.points[n - 2] ?? end
    const dx = end.x - prev.x
    const dz = end.z - prev.z
    const len = Math.hypot(dx, dz) || 1
    return {
      x: end.x,
      z: end.z,
      dx: dx / len,
      dz: dz / len,
      radius: Math.max(48, river.width * 1.9),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointsKey, waters, river.width])

  const startCap = useMemo(() => {
    const p = river.points[0]
    if (!p) return null
    return { x: p.x, z: p.z, y: height(p.x, p.z) + 1.25, radius: river.width * 0.55 }
  }, [river.points, river.width, height])

  const endCap = useMemo(() => {
    if (mouth) return null
    const n = river.points.length
    const p = river.points[n - 1]
    if (!p) return null
    return { x: p.x, z: p.z, y: height(p.x, p.z) + 1.25, radius: river.width * 0.55 }
  }, [mouth, river.points, river.width, height])


  // `height` drapes every ribbon vertex onto the terrain so rivers stay on the
  // surface when the relief slider is raised.
  const bank = useMemo(
    () => ribbonGeometry(path, river.width + 12, 0.9, height),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [path, river.width, height],
  )
  const water = useMemo(() => {
    const geo = ribbonGeometry(path, river.width, 1.2, height)
    // Normalise the ribbon UVs to world units (u across, v downstream) so the
    // ripple texture keeps the same physical scale on narrow and wide rivers.
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute
    const scale = river.width / RIVER_UV_UNIT
    for (let i = 0; i < uv.count; i++) {
      uv.setX(i, uv.getX(i) * scale)
      uv.setY(i, uv.getY(i) * scale)
    }
    uv.needsUpdate = true
    return geo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, river.width, height])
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
    // While a march is armed, every click picks the destination on the ground.
    if (store.marchLeaderId) return
    if (store.tool !== 'select') return
    e.stopPropagation()
    store.setSelection({ type: 'river', id: river.id })
    if (e.shiftKey) store.insertRiverPointAt(river.id, { x: e.point.x, z: e.point.z })
  }

  // Prevent the ground from clearing the selection when clicking the river.
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    const store = useEditor.getState()
    if (store.marchLeaderId) return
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
          roughness={0.2}
          metalness={0.1}
          normalMap={riverWaterNormal}
          normalScale={riverNormalScale}
          emissive="#bfe3ff"
          emissiveMap={riverWaterGlint}
          emissiveIntensity={0.16}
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

      {startCap && <RiverCap cap={startCap} color={river.color} opacity={river.opacity} />}
      {endCap && <RiverCap cap={endCap} color={river.color} opacity={river.opacity} />}

      {mouth && (
        <mesh
          position={[
            mouth.x + mouth.dx * mouth.radius * 0.35,
            height(mouth.x, mouth.z) + 2.1,
            mouth.z + mouth.dz * mouth.radius * 0.35,
          ]}
          rotation-x={-Math.PI / 2}
          renderOrder={3.4}
          raycast={() => null}
        >
          <circleGeometry args={[mouth.radius, 24]} />
          <meshStandardMaterial
            color={river.color}
            alphaMap={waterFade}
            normalMap={seaWaterNormal}
            normalScale={seaNormalScale}
            emissive="#cfeaff"
            emissiveMap={seaWaterGlint}
            emissiveIntensity={0.16}
            roughness={0.16}
            metalness={0.1}
            transparent
            opacity={Math.min(1, river.opacity * 0.6)}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
      )}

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

function RiverCap({
  cap,
  color,
  opacity,
}: {
  cap: { x: number; z: number; y: number; radius: number }
  color: string
  opacity: number
}) {
  return (
    <mesh position={[cap.x, cap.y, cap.z]} rotation-x={-Math.PI / 2} renderOrder={3.2} raycast={() => null}>
      <circleGeometry args={[cap.radius, 16]} />
      <meshStandardMaterial
        color={color}
        roughness={0.2}
        metalness={0.1}
        transparent
        opacity={opacity}
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-2}
      />
    </mesh>
  )
}
