import { useEffect, useMemo } from 'react'
import { Line } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import type { Vec2 } from '../map/types'
import { RIVER_DEFAULT_COLOR, RIVER_DEFAULT_WIDTH } from '../map/types'
import { buildPath, ribbonGeometry } from '../map/geometry'
import { reliefHeight } from '../map/terrain'
import { useEditor } from '../store/editor'

/** Live preview while placing river points. */
export function RiverDraft() {
  const draft = useEditor((s) => s.riverDraft)
  if (!draft || draft.length === 0) return null
  return <RiverDraftInner draft={draft} />
}

function RiverDraftInner({ draft }: { draft: Vec2[] }) {
  const cursor = useEditor((s) => s.cursor)
  const world = useEditor((s) => s.doc.world)

  const points = useMemo<Vec2[]>(() => [...draft, cursor], [draft, cursor])

  const path = useMemo(
    () => buildPath(points, true).map((p) => p.setY(reliefHeight(p.x, p.z, world))),
    [points, world],
  )

  const preview = useMemo(() => ribbonGeometry(path, RIVER_DEFAULT_WIDTH, 1.2), [path])
  useEffect(() => () => preview.dispose(), [preview])

  const linePoints = useMemo<[number, number, number][]>(
    () => path.map((p) => [p.x, p.y, p.z]),
    [path],
  )

  const closeOnFirst = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    useEditor.getState().closeRiverDraft()
  }

  return (
    <group>
      {draft.length >= 2 && (
        <mesh geometry={preview} renderOrder={3}>
          <meshBasicMaterial
            color={RIVER_DEFAULT_COLOR}
            transparent
            opacity={0.35}
            depthWrite={false}
            side={2}
          />
        </mesh>
      )}

      <Line
        points={linePoints}
        color="#58c4e3"
        lineWidth={2.4}
        dashed
        dashSize={22}
        gapSize={12}
        renderOrder={4}
      />

      {draft.map((p, i) => (
        <mesh
          key={i}
          position={[p.x, reliefHeight(p.x, p.z, world) + 1.7, p.z]}
          renderOrder={4}
          onPointerDown={i === 0 && draft.length >= 2 ? closeOnFirst : undefined}
        >
          <sphereGeometry args={[i === 0 ? 16 : 11, 12, 12]} />
          <meshBasicMaterial color={i === 0 ? '#fff3b0' : '#58c4e3'} />
        </mesh>
      ))}
    </group>
  )
}
