import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import type { HeightPoint } from '../map/types'
import { reliefHeight } from '../map/terrain'
import { useEditor } from '../store/editor'
import { beginDragTarget } from './dragState'
import { PROBE } from './probe'

/** Stable empty reference so the store selector never allocates (zustand v5). */
const EMPTY_PEAKS: HeightPoint[] = []

/** Marker materials shared by every height point. */
const PEAK_MAT = new THREE.MeshStandardMaterial({ color: '#8a6a42', roughness: 0.85, flatShading: true })
const BASIN_MAT = new THREE.MeshStandardMaterial({ color: '#3f6d8e', roughness: 0.6, flatShading: true })
const RING_MAT = new THREE.MeshBasicMaterial({
  color: '#c9a45c',
  transparent: true,
  opacity: 0.38,
  side: THREE.DoubleSide,
  depthWrite: false,
})
const SELECTED_RING_MAT = new THREE.MeshBasicMaterial({
  color: '#ffb703',
  transparent: true,
  opacity: 0.85,
  side: THREE.DoubleSide,
  depthWrite: false,
})
/** Invisible pick target so drag/clicks never miss the thin cone. */
const HIT_MAT = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })

const CONE = new THREE.ConeGeometry(1, 1, 7)
const RING_GEO = new THREE.RingGeometry(0.94, 1, 56)

export function PeakLayer() {
  const peaks = useEditor((s) => s.doc.world.peaks ?? EMPTY_PEAKS)
  const selection = useEditor((s) => s.selection)

  if (PROBE.has('nopeaks') || peaks.length === 0) return null

  return (
    <group>
      {peaks.map((peak) => (
        <PeakMarker key={peak.id} peak={peak} selected={selection?.type === 'peak' && selection.id === peak.id} />
      ))}
    </group>
  )
}

function PeakMarker({ peak, selected }: { peak: HeightPoint; selected: boolean }) {
  const world = useEditor((s) => s.doc.world)
  const ringRef = useRef<THREE.Mesh>(null)
  const groundY = useMemo(() => reliefHeight(peak.x, peak.z, world), [peak.x, peak.z, world])

  // Visual cone: 24-unit footprint, height follows the point's real height.
  const coneH = Math.max(34, Math.min(220, Math.abs(peak.height)))
  const isBasin = peak.height < 0

  /* Gentle pulse on the selection ring so the active point reads at a glance. */
  useFrame(({ clock }) => {
    const ring = ringRef.current
    if (!ring) return
    const material = ring.material as THREE.MeshBasicMaterial
    material.opacity = 0.55 + Math.sin(clock.elapsedTime * 4) * 0.28
  })

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return
    const store = useEditor.getState()
    // While a march is armed, every click picks the destination on the ground.
    if (store.marchLeaderId) return
    if (store.tool !== 'select') return
    e.stopPropagation()
    store.setSelection({ type: 'peak', id: peak.id })
    beginDragTarget({ kind: 'peak', id: peak.id })
  }

  // Keep the ground from clearing the selection when clicking the marker.
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    const store = useEditor.getState()
    if (store.marchLeaderId) return
    if (store.tool === 'select') {
      e.stopPropagation()
      if (e.delta <= 4) store.setSelection({ type: 'peak', id: peak.id })
    } else if (store.tool === 'terrain') {
      e.stopPropagation()
    }
  }

  return (
    <group position={[peak.x, 0, peak.z]}>
      {/* Falloff-radius ring on the ground */}
      <mesh
        geometry={RING_GEO}
        material={selected ? SELECTED_RING_MAT : RING_MAT}
        rotation-x={-Math.PI / 2}
        position={[0, groundY + 2.2, 0]}
        scale={[peak.radius, peak.radius, 1]}
        raycast={() => null}
      />

      {/* Cone beacon: apex up for hills, flipped apex-down for basins */}
      <mesh
        geometry={CONE}
        material={isBasin ? BASIN_MAT : PEAK_MAT}
        position={[0, groundY + coneH / 2, 0]}
        scale={[24, coneH, 24]}
        rotation-x={isBasin ? Math.PI : 0}
        castShadow
        onPointerDown={onPointerDown}
        onClick={onClick}
      />

      {/* Invisible drag/click target around the tip */}
      <mesh
        position={[0, groundY + coneH + 6, 0]}
        material={HIT_MAT}
        onPointerDown={onPointerDown}
        onClick={onClick}
      >
        <sphereGeometry args={[36, 8, 8]} />
      </mesh>
    </group>
  )
}
