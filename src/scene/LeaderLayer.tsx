import { useEffect, useMemo, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Leader } from '../map/types'
import { soldierModelCount } from '../map/types'
import { reliefHeight } from '../map/terrain'
import { hashString, mulberry32 } from '../map/util'
import { useEditor } from '../store/editor'
import { beginDragTarget } from './dragState'
import { PROBE } from './probe'

/** Hard cap per army: keeps the biggest stacks cheap on integrated GPUs. */
const MAX_SOLDIERS = 140
/** Full block (leader + soldiers) is drawn closer than this camera distance. */
const NEAR_DIST = 5200
/** Past this the army collapses to a single marker. */
const FAR_DIST = 6800
/**
 * Armies are drawn at 2x the raw soldier geometry: a footman is ~21 units tall
 * so the blocks clear the 22–35 unit grass tufts and read next to city towers.
 */
const ARMY_SCALE = 2

/* ---------- shared materials ---------- */

const SOLDIER_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, flatShading: true })
const SHIELD_MAT = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, flatShading: true })
const DUST_MAT = new THREE.MeshBasicMaterial({
  color: '#d9c49a',
  transparent: true,
  opacity: 0.22,
  depthWrite: false,
})
const RING_MAT = new THREE.MeshBasicMaterial({
  color: '#ffc23d',
  transparent: true,
  opacity: 0.85,
  side: THREE.DoubleSide,
  depthWrite: false,
})

/* ---------- shared geometry ---------- */

/** Merge helper: bake a flat colour into a primitive so one draw call covers it. */
function colorize(geo: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const color = new THREE.Color(hex)
  const count = geo.attributes.position.count
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    colors[i * 3] = color.r
    colors[i * 3 + 1] = color.g
    colors[i * 3 + 2] = color.b
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geo
}

/** One low-poly spearman: legs, torso, armour, arms, head, helmet, spear. */
const SOLDIER_GEO = (() => {
  const parts: THREE.BufferGeometry[] = []
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, hex: string) => {
    const g = new THREE.BoxGeometry(w, h, d)
    g.translate(x, y, z)
    parts.push(colorize(g, hex))
  }

  box(1.4, 3.2, 1.5, -0.85, 1.6, 0, '#5c4a33')
  box(1.4, 3.2, 1.5, 0.85, 1.6, 0, '#5c4a33')
  box(3.4, 4.2, 2.2, 0, 5.4, 0, '#c8b895')
  box(3.7, 1.7, 2.5, 0, 6.9, 0, '#8f8778')
  box(1.1, 3.5, 1.1, -2.15, 5.2, 0, '#c8b895')
  box(1.1, 3.5, 1.1, 2.15, 5.2, 0, '#c8b895')
  box(1.7, 1.7, 1.7, 0, 8.5, 0, '#c49a6c')

  const helmet = new THREE.ConeGeometry(1.5, 2, 6)
  helmet.translate(0, 9.9, 0)
  parts.push(colorize(helmet, '#6d6557'))

  const shaft = new THREE.CylinderGeometry(0.16, 0.16, 16, 5)
  shaft.translate(2.5, 8, 0.4)
  parts.push(colorize(shaft, '#6b4f33'))

  const tip = new THREE.ConeGeometry(0.4, 1.6, 4)
  tip.translate(2.5, 16.8, 0.4)
  parts.push(colorize(tip, '#9a9488'))

  const merged = mergeGeometries(parts, false)!
  parts.forEach((p) => p.dispose())
  merged.computeVertexNormals()
  return merged
})()

const SHIELD_GEO = (() => {
  const g = new THREE.BoxGeometry(0.32, 3.4, 2.6)
  g.translate(-2.05, 5.2, 0.5)
  return g
})()

const DUST_GEO = new THREE.IcosahedronGeometry(2.8, 0)
const RING_GEO = new THREE.RingGeometry(38, 50, 40)
const FAR_GEO = new THREE.OctahedronGeometry(12, 0)

/**
 * The commander (horse, rider, sword and banner pole) baked into one
 * vertex-coloured mesh: an army costs a handful of draw calls, not twenty.
 * The cloak and the banner flag stay separate so they can follow the faction
 * colour and the canvas texture.
 */
const COMMANDER_GEO = (() => {
  const parts: THREE.BufferGeometry[] = []
  const add = (
    geo: THREE.BufferGeometry,
    hex: string,
    [x, y, z]: [number, number, number],
    rot?: [number, number, number],
  ) => {
    if (rot) geo.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])))
    geo.translate(x, y, z)
    parts.push(colorize(geo, hex))
  }
  const box = (
    w: number,
    h: number,
    d: number,
    pos: [number, number, number],
    hex: string,
    rot?: [number, number, number],
  ) => add(new THREE.BoxGeometry(w, h, d), hex, pos, rot)
  const cone = (
    r: number,
    h: number,
    segments: number,
    pos: [number, number, number],
    hex: string,
    rot?: [number, number, number],
  ) => add(new THREE.ConeGeometry(r, h, segments), hex, pos, rot)
  const cyl = (
    r: number,
    h: number,
    segments: number,
    pos: [number, number, number],
    hex: string,
    rot?: [number, number, number],
  ) => add(new THREE.CylinderGeometry(r, r, h, segments), hex, pos, rot)

  const HORSE = '#6b4a33'
  const DARK = '#4a3323'
  const CLOTH = '#c9b895'
  const METAL = '#8c8577'

  // Horse: barrel, chest, neck, head, mane, tail, four legs. Keep it pony
  // sized — the rider is the tall element and a big horse drowns the block.
  box(10, 4.8, 19, [0, 9.5, 0], HORSE)
  box(9.5, 4.5, 7, [0, 10.5, 8.5], HORSE)
  box(4.4, 7.5, 4.4, [0, 14.5, 11.5], HORSE, [0.5, 0, 0])
  box(3.8, 3.4, 6.6, [0, 17.8, 15], HORSE)
  box(1.2, 1.7, 6, [0, 12.8, 10], DARK, [0.5, 0, 0])
  box(1.5, 6.6, 1.5, [0, 11, -10.5], DARK, [-0.6, 0, 0])
  for (const side of [-1, 1]) {
    for (const z of [-6.5, 5.5]) box(1.6, 7.5, 1.9, [side * 3.4, 3.75, z], DARK)
  }

  // Saddle blanket + rider (the rider keeps human proportions).
  box(11, 1.8, 13, [0, 13.2, 0], CLOTH)
  box(5, 6.5, 3.2, [0, 16.6, 0], CLOTH)
  box(5.4, 3, 3.8, [0, 17.6, 0.6], METAL)
  box(3, 3.2, 3, [0, 21.6, 0], '#c79b6b')
  cone(2.4, 3, 6, [0, 23.8, 0], METAL, [0, Math.PI / 6, 0])
  box(1.2, 4, 1.2, [-3, 17.2, 0], CLOTH, [0, 0, 0.4])
  box(1.2, 4, 1.2, [3, 17.2, 0.6], CLOTH, [0, 0, -0.5])

  // Sword and banner pole.
  cyl(0.34, 34, 5, [5, 18, 4], '#5d4128', [0, 0, -0.14])
  cone(0.8, 3, 4, [7.4, 35, 4], METAL, [0, 0, -0.14])
  // Banner pole: planted at the left edge of the cloth and behind it, so the
  // wood never cuts across the painted headcount from any camera angle.
  cyl(0.4, 96, 6, [-16.5, 48, -8.5], '#3f2c1b')

  const merged = mergeGeometries(parts, false)!
  parts.forEach((p) => p.dispose())
  merged.computeVertexNormals()
  return merged
})()

/* ---------- banner ---------- */

function makeBannerTexture(name: string, soldiers: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createLinearGradient(0, 0, 0, 256)
  gradient.addColorStop(0, '#f4e6c4')
  gradient.addColorStop(1, '#e3cfa4')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 512, 256)
  ctx.strokeStyle = 'rgba(86, 56, 28, 0.75)'
  ctx.lineWidth = 10
  ctx.strokeRect(14, 14, 484, 228)

  const title = name.trim() || '—'
  ctx.fillStyle = '#2b1c0e'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  let size = 68
  do {
    ctx.font = `700 ${size}px "Songti SC", "SimSun", "Noto Serif SC", serif`
    size -= 4
  } while (ctx.measureText(title).width > 360 && size > 28)
  ctx.fillText(title, 262, 100, 380)

  ctx.fillStyle = '#7a3a26'
  ctx.font = '700 60px "Songti SC", "SimSun", "Noto Serif SC", serif'
  ctx.fillText(soldiers.toLocaleString('en-US'), 262, 184, 380)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/* ---------- reduced motion ---------- */

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (PROBE.has('noflow') || typeof window === 'undefined') return true
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })

  useEffect(() => {
    if (PROBE.has('noflow')) return
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  return reduced
}

/* ---------- commander model ---------- */

function Commander({
  leader,
  bodyRef,
  bannerRef,
  texture,
}: {
  leader: Leader
  bodyRef: RefObject<THREE.Group | null>
  bannerRef: RefObject<THREE.Group | null>
  texture: THREE.CanvasTexture
}) {
  return (
    <group ref={bodyRef}>
      <mesh geometry={COMMANDER_GEO} material={SOLDIER_MAT} castShadow />

      {/* Cloak picks up the faction colour */}
      <mesh position={[0, 15.6, -2.4]} rotation-x={0.36}>
        <planeGeometry args={[8.4, 12]} />
        <meshStandardMaterial color={leader.color} roughness={0.85} side={THREE.DoubleSide} />
      </mesh>

      {/* Banner cloth. The group origin is the pole axis (x = -16.5, the hoist
          side), so the wave animation swings the cloth around the pole instead
          of spinning it about its own centre. The panels sit at 0 / -0.5 in Z
          so each side renders its own readable copy (no z-fighting flip), and
          the faction edge stays on the hoist side, never over the text. */}
      <group ref={bannerRef} position={[-16.5, 76, -6]} rotation-y={0.16}>
        <mesh position={[25.5, 0, 0]}>
          <planeGeometry args={[50, 28]} />
          <meshBasicMaterial map={texture} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        <mesh position={[25.5, 0, -0.5]} scale={[-1, 1, 1]}>
          <planeGeometry args={[50, 28]} />
          <meshBasicMaterial map={texture} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        <mesh position={[0.5, 0, -0.8]}>
          <planeGeometry args={[6, 28]} />
          <meshBasicMaterial color={leader.color} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  )
}

/* ---------- one army ---------- */

function LeaderUnit({ leader, selected }: { leader: Leader; selected: boolean }) {
  const world = useEditor((s) => s.doc.world)
  const reduced = useReducedMotion()
  const rootRef = useRef<THREE.Group>(null)
  const nearRef = useRef<THREE.Group>(null)
  const farRef = useRef<THREE.Group>(null)
  const commanderRef = useRef<THREE.Group>(null)
  const bannerRef = useRef<THREE.Group>(null)
  const soldierRef = useRef<THREE.InstancedMesh>(null)
  const shieldRef = useRef<THREE.InstancedMesh>(null)
  const dustRef = useRef<THREE.InstancedMesh>(null)
  const ringRef = useRef<THREE.Mesh>(null)

  const seed = useMemo(() => hashString(leader.id), [leader.id])
  const texture = useMemo(
    () => makeBannerTexture(leader.name, leader.soldiers),
    [leader.name, leader.soldiers],
  )
  useEffect(() => () => texture.dispose(), [texture])

  // Stable per-soldier jitter so the block does not shimmer between frames.
  const jitter = useMemo(() => {
    const rnd = mulberry32(seed)
    return Array.from({ length: MAX_SOLDIERS }, () => ({
      dx: (rnd() - 0.5) * 4,
      dz: (rnd() - 0.5) * 4,
      phase: rnd() * Math.PI * 2,
      scale: 0.9 + rnd() * 0.2,
    }))
  }, [seed])

  const display = useRef({ x: leader.x, z: leader.z, yaw: ((leader.rot ?? 0) * Math.PI) / 180 })
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const tmp = useMemo(() => new THREE.Vector3(), [])

  // Re-tint shields when the faction colour changes (one buffer upload).
  useEffect(() => {
    const shields = shieldRef.current
    if (!shields) return
    const color = new THREE.Color(leader.color)
    for (let i = 0; i < shields.count; i++) shields.setColorAt(i, color)
    if (shields.instanceColor) shields.instanceColor.needsUpdate = true
  }, [leader.color, leader.soldiers])

  useFrame((state, delta) => {
    const root = rootRef.current
    if (!root) return
    const dt = Math.min(delta, 0.05)
    const time = state.clock.elapsedTime
    const pos = display.current

    const dx = leader.x - pos.x
    const dz = leader.z - pos.z
    const gap = Math.hypot(dx, dz)
    if (gap > 1200) {
      // Undo / template load: jump instead of sliding across the map.
      pos.x = leader.x
      pos.z = leader.z
    } else if (gap > 0.01) {
      const k = 1 - Math.exp(-dt * 16)
      pos.x += dx * k
      pos.z += dz * k
    }

    const moving = gap > 2
    const targetYaw = moving
      ? Math.atan2(dx, dz)
      : ((leader.rot ?? 0) * Math.PI) / 180
    let diff = ((targetYaw - pos.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI
    pos.yaw += diff * (1 - Math.exp(-dt * 10))

    const y = reliefHeight(pos.x, pos.z, world)
    root.position.set(pos.x, y, pos.z)
    root.rotation.y = pos.yaw

    // Distance tiers.
    tmp.set(pos.x, y + 30, pos.z)
    const distance = state.camera.position.distanceTo(tmp)
    const near = distance < NEAR_DIST
    const far = distance >= FAR_DIST
    if (nearRef.current) nearRef.current.visible = !far
    if (farRef.current) farRef.current.visible = far

    // Commander bob and banner sway.
    if (commanderRef.current) {
      const bob = reduced
        ? 0
        : moving
          ? Math.abs(Math.sin(time * 9 + seed * 0.01)) * 1.8
          : Math.sin(time * 1.7 + seed * 0.01) * 0.45
      commanderRef.current.position.y = bob
      commanderRef.current.rotation.x = reduced || !moving ? 0 : Math.sin(time * 9 + seed * 0.01) * 0.025
    }
    if (bannerRef.current) {
      bannerRef.current.rotation.y = 0.16 + (reduced ? 0 : Math.sin(time * 2.1 + seed * 0.01) * 0.13)
    }

    if (ringRef.current) {
      ringRef.current.visible = selected && !far
      const ringMat = ringRef.current.material as THREE.MeshBasicMaterial
      ringMat.opacity = reduced ? 0.85 : 0.62 + Math.sin(time * 4) * 0.26
    }

    // Soldiers: only the near tier pays for matrices.
    const soldiers = soldierRef.current
    const shields = shieldRef.current
    const dust = dustRef.current
    const count = soldierModelCount(leader.soldiers)
    const cols = Math.max(1, Math.ceil(Math.sqrt(count)))
    const spacing = 10.5
    if (soldiers) {
      soldiers.visible = near
      if (near) {
        soldiers.count = count
        if (shields) {
          shields.visible = true
          shields.count = count
        }
        for (let i = 0; i < count; i++) {
          const row = Math.floor(i / cols)
          const col = i % cols
          const j = jitter[i]
          const stagger = (row % 2) * spacing * 0.5
          const gait = reduced ? 0 : Math.sin(time * 9 + j.phase)
          const bob = reduced ? 0 : moving ? Math.abs(gait) * 1.7 : Math.sin(time * 2 + j.phase) * 0.25
          const lean = reduced ? 0 : moving ? gait * 0.1 : 0
          dummy.position.set(
            (col - (cols - 1) / 2) * spacing + stagger + j.dx,
            bob,
            -26 - row * spacing + j.dz,
          )
          dummy.rotation.set(lean, moving ? 0 : Math.sin(time * 0.6 + j.phase) * 0.04, 0)
          dummy.scale.setScalar(j.scale)
          dummy.updateMatrix()
          soldiers.setMatrixAt(i, dummy.matrix)
          if (shields) shields.setMatrixAt(i, dummy.matrix)
        }
        soldiers.instanceMatrix.needsUpdate = true
        if (shields) shields.instanceMatrix.needsUpdate = true
      }
    }
    if (shields) shields.visible = near

    if (dust) {
      dust.visible = near && moving && !reduced
      if (dust.visible) {
        for (let i = 0; i < 14; i++) {
          const t = (time * 0.85 + i / 14) % 1
          const puff = jitter[i]
          dummy.position.set(
            puff.dx * 2.4,
            t * 9,
            -34 - (i % 4) * 12 + puff.dz,
          )
          const scale = Math.sin(Math.PI * t) * (0.6 + (i % 3) * 0.25)
          dummy.rotation.set(0, puff.phase + t * 2, 0)
          dummy.scale.setScalar(Math.max(0.001, scale))
          dummy.updateMatrix()
          dust.setMatrixAt(i, dummy.matrix)
        }
        dust.instanceMatrix.needsUpdate = true
      }
    }
  })

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return
    const store = useEditor.getState()
    // While a march is armed, every click picks the destination on the ground.
    if (store.marchLeaderId) return
    if (store.tool !== 'select' && store.tool !== 'leader') return
    e.stopPropagation()
    store.setSelection({ type: 'leader', id: leader.id })
    if (store.tool === 'select') beginDragTarget({ kind: 'leader', id: leader.id })
  }

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    const store = useEditor.getState()
    if (store.marchLeaderId) return
    if (store.tool !== 'select' && store.tool !== 'leader') return
    e.stopPropagation()
    if (e.delta > 4) return
    store.setSelection({ type: 'leader', id: leader.id })
  }

  return (
    <group ref={rootRef}>
      <group scale={ARMY_SCALE}>
        {/* Pick volumes: the commander banner block and every soldier instance. */}
        <mesh position={[5, 46, 0]} onPointerDown={onPointerDown} onClick={onClick}>
          <boxGeometry args={[60, 96, 34]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>

        <group ref={nearRef}>
          <Commander leader={leader} bodyRef={commanderRef} bannerRef={bannerRef} texture={texture} />

          <instancedMesh
            ref={soldierRef}
            args={[SOLDIER_GEO, SOLDIER_MAT, MAX_SOLDIERS]}
            castShadow
            frustumCulled={false}
            onPointerDown={onPointerDown}
            onClick={onClick}
          />
          <instancedMesh
            ref={shieldRef}
            args={[SHIELD_GEO, SHIELD_MAT, MAX_SOLDIERS]}
            frustumCulled={false}
            raycast={() => null}
          />

          <instancedMesh
            ref={dustRef}
            args={[DUST_GEO, DUST_MAT, 14]}
            frustumCulled={false}
            raycast={() => null}
          />

          <mesh
            ref={ringRef}
            geometry={RING_GEO}
            material={RING_MAT}
            rotation-x={-Math.PI / 2}
            position={[0, 1.6, 0]}
            raycast={() => null}
          />
        </group>

        <group ref={farRef} visible={false}>
          <mesh position={[0, 45, 0]} onPointerDown={onPointerDown} onClick={onClick}>
            <boxGeometry args={[44, 90, 44]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
          </mesh>
          <mesh geometry={FAR_GEO} position={[0, 52, 0]} raycast={() => null}>
            <meshStandardMaterial color={leader.color} roughness={0.7} flatShading />
          </mesh>
          <mesh position={[0, 26, 0]} raycast={() => null}>
            <cylinderGeometry args={[1.4, 1.4, 52, 5]} />
            <meshStandardMaterial color="#3f2c1b" roughness={0.9} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

/* ---------- layer ---------- */

export function LeaderLayer() {
  const leaders = useEditor((s) => s.doc.leaders)
  const selection = useEditor((s) => s.selection)

  return (
    <group>
      {leaders.map((leader) => (
        <LeaderUnit
          key={leader.id}
          leader={leader}
          selected={selection?.type === 'leader' && selection.id === leader.id}
        />
      ))}
    </group>
  )
}
