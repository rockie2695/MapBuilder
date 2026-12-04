import { useEffect, useMemo } from 'react'
import { Line } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import type { Vec2 } from '../map/types'
import { shapeGeometryFromPolygon } from '../map/geometry'
import { reliefHeight, worldHeight } from '../map/terrain'
import { useEditor } from '../store/editor'

export function AreaDraft() {
  const draft = useEditor((s) => s.draft)
  if (!draft || draft.length === 0) return null
  return <AreaDraftInner draft={draft} />
}

function AreaDraftInner({ draft }: { draft: Vec2[] }) {
  const cursor = useEditor((s) => s.cursor)
  const areaColor = useEditor((s) => s.areaColor)
  const world = useEditor((s) => s.doc.world)

  const points = useMemo<Vec2[]>(() => [...draft, cursor], [draft, cursor])

  const geometry = useMemo(
    () => (points.length >= 3 ? shapeGeometryFromPolygon(points) : null),
    [points],
  )
  useEffect(() => () => geometry?.dispose(), [geometry])

  const linePoints = useMemo<[number, number, number][]>(() => {
    const height = worldHeight(world)
    return points.map((p) => [p.x, height(p.x, p.z) + 1.5, p.z])
  }, [points, world])

  const closeOnFirst = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    useEditor.getState().closeDraft()
  }

  return (
    <group>
      {geometry && (
        <mesh geometry={geometry} position={[0, 1, 0]} renderOrder={3}>
          <meshBasicMaterial
            color={areaColor}
            transparent
            opacity={0.32}
            depthWrite={false}
            side={2}
          />
        </mesh>
      )}

      <Line
        points={linePoints}
        color="#f0b429"
        lineWidth={2.4}
        dashed
        dashSize={22}
        gapSize={12}
        renderOrder={4}
      />

      {draft.map((p, i) => (
        <mesh
          key={i}
          position={[p.x, reliefHeight(p.x, p.z, world) + 1.6, p.z]}
          renderOrder={4}
          onPointerDown={i === 0 && draft.length >= 3 ? closeOnFirst : undefined}
        >
          <sphereGeometry args={[i === 0 ? 16 : 11, 12, 12]} />
          <meshBasicMaterial color={i === 0 ? '#fff3b0' : '#f0b429'} />
        </mesh>
      ))}
    </group>
  )
}
