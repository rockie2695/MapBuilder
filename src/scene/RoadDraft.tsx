import { useEffect, useMemo } from 'react'
import { Line } from '@react-three/drei'
import type { Vec2 } from '../map/types'
import { buildPath, ribbonGeometry } from '../map/geometry'
import { reliefHeight } from '../map/terrain'
import { useEditor } from '../store/editor'

/** Rubber-band preview from the selected road start to the cursor. */
export function RoadDraft() {
  const tool = useEditor((s) => s.tool)
  const roadStart = useEditor((s) => s.roadStart)
  const cities = useEditor((s) => s.doc.cities)
  const cursor = useEditor((s) => s.cursor)
  const width = useEditor((s) => s.roadWidth)
  const smooth = useEditor((s) => s.roadSmooth)

  if (tool !== 'road' || !roadStart) return null

  const a: Vec2 | undefined = roadStart.kind === 'city'
    ? cities.find((city) => city.id === roadStart.id)
    : roadStart.point
  if (!a) return null

  return <RoadDraftInner a={a} b={cursor} width={width} smooth={smooth} />
}

function RoadDraftInner({
  a,
  b,
  width,
  smooth,
}: {
  a: Vec2
  b: Vec2
  width: number
  smooth: boolean
}) {
  const world = useEditor((s) => s.doc.world)
  const distance = Math.hypot(b.x - a.x, b.z - a.z)
  const path = useMemo(
    () => buildPath([a, b], smooth).map((p) => p.setY(reliefHeight(p.x, p.z, world))),
    [a, b, smooth, world],
  )

  const casing = useMemo(
    () => (distance > 1 ? ribbonGeometry(path, width + 11, 2) : null),
    [path, width, distance],
  )
  const surface = useMemo(
    () => (distance > 1 ? ribbonGeometry(path, width, 2.3) : null),
    [path, width, distance],
  )

  useEffect(() => () => casing?.dispose(), [casing])
  useEffect(() => () => surface?.dispose(), [surface])

  const linePoints = useMemo<[number, number, number][]>(
    () => [
      [a.x, reliefHeight(a.x, a.z, world) + 2.8, a.z],
      [b.x, reliefHeight(b.x, b.z, world) + 2.8, b.z],
    ],
    [a, b, world],
  )

  return (
    <group>
      {casing && (
        <mesh geometry={casing} renderOrder={5} raycast={() => null}>
          <meshBasicMaterial color="#4a3a26" transparent opacity={0.4} depthWrite={false} side={2} />
        </mesh>
      )}
      {surface && (
        <mesh geometry={surface} renderOrder={6} raycast={() => null}>
          <meshBasicMaterial color="#e9d9b3" transparent opacity={0.55} depthWrite={false} side={2} />
        </mesh>
      )}

      <Line
        points={linePoints}
        color="#4fd1c5"
        lineWidth={2.4}
        dashed
        dashSize={22}
        gapSize={12}
        renderOrder={7}
        raycast={() => null}
      />

      {distance > 1 && (
        <mesh
          rotation-x={-Math.PI / 2}
          position={[b.x, reliefHeight(b.x, b.z, world) + 4, b.z]}
          renderOrder={7}
          raycast={() => null}
        >
          <ringGeometry args={[18, 28, 28]} />
          <meshBasicMaterial color="#4fd1c5" transparent opacity={0.8} side={2} />
        </mesh>
      )}
    </group>
  )
}
