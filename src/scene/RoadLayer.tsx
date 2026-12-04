import { useEffect, useMemo } from 'react'
import { Line } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import type { Road, RoadKind, Vec2 } from '../map/types'
import { buildRoadPath, ribbonGeometry, roadEndpoints } from '../map/geometry'
import { worldHeight } from '../map/terrain'
import { useEditor } from '../store/editor'

const SURFACE: Record<RoadKind, string> = {
  land: '#e9d9b3',
  sea: '#7cb6d8',
  rail: '#bfb9ab',
}

const CASING: Record<RoadKind, string> = {
  land: '#4a3a26',
  sea: '#2b4a60',
  rail: '#5b564d',
}

export function RoadLayer() {
  const cities = useEditor((s) => s.doc.cities)
  const roads = useEditor((s) => s.doc.roads)
  const selection = useEditor((s) => s.selection)
  const roadStart = useEditor((s) => s.roadStart)

  const byId = useMemo(() => new Map(cities.map((c) => [c.id, c])), [cities])

  const startPoint: Vec2 | undefined = roadStart
    ? roadStart.kind === 'city'
      ? byId.get(roadStart.id)
      : roadStart.point
    : undefined

  return (
    <group>
      {roads.map((road) => {
        const ends = roadEndpoints(road, cities)
        if (!ends) return null
        return (
          <RoadView
            key={road.id}
            road={road}
            a={ends.a}
            b={ends.b}
            selected={selection?.type === 'road' && selection.id === road.id}
          />
        )
      })}
      {startPoint && (
        <mesh rotation-x={-Math.PI / 2} position={[startPoint.x, 3.8, startPoint.z]}>
          <ringGeometry args={[52, 62, 48]} />
          <meshBasicMaterial color="#4fd1c5" transparent opacity={0.85} side={2} />
        </mesh>
      )}
    </group>
  )
}

function RoadView({
  road,
  a,
  b,
  selected,
}: {
  road: Road
  a: Vec2
  b: Vec2
  selected: boolean
}) {
  const world = useEditor((s) => s.doc.world)

  const path = useMemo(() => {
    const height = worldHeight(world)
    return buildRoadPath(a, road.via, b, road.smooth).map((p) => p.setY(height(p.x, p.z)))
  }, [a, b, road.via, road.smooth, world])

  const casing = useMemo(() => ribbonGeometry(path, road.width + 11, 1.2), [path, road.width])
  const surface = useMemo(() => ribbonGeometry(path, road.width, 1.8), [path, road.width])
  const hit = useMemo(
    () => ribbonGeometry(path, Math.max(road.width + 30, 52), 1.5),
    [path, road.width],
  )

  useEffect(() => () => casing.dispose(), [casing])
  useEffect(() => () => surface.dispose(), [surface])
  useEffect(() => () => hit.dispose(), [hit])

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return
    const store = useEditor.getState()
    if (store.tool !== 'select') return
    e.stopPropagation()
    store.setSelection({ type: 'road', id: road.id })
    if (e.shiftKey) store.insertViaAt(road.id, { x: e.point.x, z: e.point.z })
  }

  // Prevent the ground from clearing the selection / cancelling a pending road end.
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    const store = useEditor.getState()
    if (store.tool === 'select') {
      e.stopPropagation()
      if (e.delta <= 4) store.setSelection({ type: 'road', id: road.id })
    } else if (store.tool === 'road') {
      e.stopPropagation()
    }
  }

  return (
    <group>
      <mesh geometry={surface} receiveShadow>
        <meshStandardMaterial
          color={SURFACE[road.kind]}
          roughness={0.9}
          side={2}
        />
      </mesh>
      <mesh geometry={casing} receiveShadow>
        <meshStandardMaterial color={CASING[road.kind]} roughness={0.95} side={2} />
      </mesh>
      <mesh geometry={hit} onPointerDown={onPointerDown} onClick={onClick}>
        <meshBasicMaterial
          transparent
          opacity={0}
          depthWrite={false}
          colorWrite={false}
          side={2}
        />
      </mesh>

      {selected && (
        <Line
          points={path.map((p) => [p.x, 2.3, p.z] as [number, number, number])}
          color="#ffb703"
          lineWidth={2}
          transparent
          opacity={0.9}
        />
      )}
    </group>
  )
}
