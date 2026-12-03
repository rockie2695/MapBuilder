import { useMemo } from 'react'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import type { City } from '../map/types'
import { hashString, mulberry32 } from '../map/util'
import { useEditor } from '../store/editor'
import { beginDragTarget } from './dragState'

const PLINTH_MAT = new THREE.MeshStandardMaterial({ color: '#9a8464', roughness: 0.92 })
const WALL_STONE = new THREE.MeshStandardMaterial({ color: '#b3a488', roughness: 0.9, side: THREE.DoubleSide })
const HOUSE_A = new THREE.MeshStandardMaterial({ color: '#e9dab6', roughness: 0.88 })
const HOUSE_B = new THREE.MeshStandardMaterial({ color: '#dcc9a2', roughness: 0.88 })
const HOUSE_C = new THREE.MeshStandardMaterial({ color: '#cdb98f', roughness: 0.88 })
const WOOD_MAT = new THREE.MeshStandardMaterial({ color: '#6e5238', roughness: 0.95 })
const LIGHTHOUSE_MAT = new THREE.MeshStandardMaterial({ color: '#f2ead6', roughness: 0.8 })
const ROOF_CITY = new THREE.MeshStandardMaterial({ color: '#7c3f2c', roughness: 0.75 })
const ROOF_TOWN = new THREE.MeshStandardMaterial({ color: '#6b4a33', roughness: 0.75 })
const ROOF_PORT = new THREE.MeshStandardMaterial({ color: '#3d5a66', roughness: 0.75 })
const KEEP_MAT = new THREE.MeshStandardMaterial({ color: '#d6c49d', roughness: 0.85 })

interface HouseSpec {
  x: number
  z: number
  w: number
  h: number
  rot: number
  tone: number
}

export function CityLayer() {
  const cities = useEditor((s) => s.doc.cities)
  const selection = useEditor((s) => s.selection)

  return (
    <group>
      {cities.map((city) => (
        <CityView
          key={city.id}
          city={city}
          selected={selection?.type === 'city' && selection.id === city.id}
        />
      ))}
    </group>
  )
}

function CityView({ city, selected }: { city: City; selected: boolean }) {
  const seed = useMemo(() => hashString(city.id), [city.id])
  const houses = useMemo(() => buildHouses(seed, city.kind), [seed, city.kind])
  const roofMat = city.kind === 'port' ? ROOF_PORT : city.kind === 'city' ? ROOF_CITY : ROOF_TOWN

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return
    const store = useEditor.getState()
    if (store.tool === 'select') {
      e.stopPropagation()
      store.setSelection({ type: 'city', id: city.id })
      beginDragTarget({ kind: 'city', id: city.id })
    } else if (store.tool === 'road') {
      e.stopPropagation()
      store.roadClick(city.id)
    } else {
      e.stopPropagation()
      store.setSelection({ type: 'city', id: city.id })
    }
  }

  return (
    <group>
      <group position={[city.x, 0, city.z]} scale={city.size * 1.3}>
        {/* terrace */}
        <mesh position={[0, 1.7, 0]} material={PLINTH_MAT} castShadow receiveShadow>
          <cylinderGeometry args={[30, 34, 3.4, 10]} />
        </mesh>

        {/* houses along the main street */}
        {houses.map((h, i) => (
          <group key={i} position={[h.x, 3.4, h.z]} rotation-y={h.rot}>
            <mesh
              position={[0, h.h / 2, 0]}
              material={h.tone > 0.62 ? HOUSE_A : h.tone > 0.3 ? HOUSE_B : HOUSE_C}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[h.w, h.h, h.w * 0.82]} />
            </mesh>
            <mesh position={[0, h.h + 1.7, 0]} material={roofMat} castShadow>
              <coneGeometry args={[h.w * 0.74, 4.6, 4]} />
            </mesh>
          </group>
        ))}

        {/* kind-specific landmark */}
        {city.kind === 'city' && <Keep />}
        {city.kind === 'town' && <Chapel />}
        {city.kind === 'port' && <Harbor seed={seed} />}

        {/* defensive ring */}
        {city.kind !== 'port' && <WallRing kind={city.kind} roofMat={roofMat} />}

        <mesh position={[0, 16, 0]} onPointerDown={onPointerDown}>
          <sphereGeometry args={[58, 10, 10]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
      </group>

      {selected && (
        <mesh rotation-x={-Math.PI / 2} position={[city.x, 3.4, city.z]}>
          <ringGeometry args={[38 * city.size, 46 * city.size, 48]} />
          <meshBasicMaterial color="#ffc23d" transparent opacity={0.9} side={THREE.DoubleSide} />
        </mesh>
      )}

      <Html
        position={[city.x, 64 * city.size * 1.3 + 22, city.z]}
        center
        zIndexRange={[5, 0]}
        style={{ pointerEvents: 'none', userSelect: 'none' }}
      >
        <div className={`city-label${selected ? ' is-selected' : ''}`}>{city.name}</div>
      </Html>
    </group>
  )
}

/** Two rows of buildings flanking a main street along X. */
function buildHouses(seed: number, kind: City['kind']): HouseSpec[] {
  const rnd = mulberry32(seed ^ 0x77aa)
  const perRow = 3 + Math.floor(rnd() * 3)
  const out: HouseSpec[] = []
  for (let row = 0; row < 2; row++) {
    const side = row === 0 ? 1 : -1
    for (let i = 0; i < perRow; i++) {
      const t = perRow === 1 ? 0.5 : i / (perRow - 1)
      out.push({
        x: (t - 0.5) * 42 + (rnd() - 0.5) * 4,
        z: side * (9 + rnd() * 9),
        w: 5 + rnd() * 3.4,
        h: 6 + rnd() * 7,
        rot: (rnd() - 0.5) * 0.16,
        tone: rnd(),
      })
    }
  }
  if (kind === 'city') {
    // a couple of outskirt sheds for the big cities
    const n = 2 + Math.floor(rnd() * 3)
    for (let i = 0; i < n; i++) {
      const angle = rnd() * Math.PI * 2
      const dist = 17 + rnd() * 7
      out.push({
        x: Math.cos(angle) * dist,
        z: Math.sin(angle) * dist,
        w: 4.4 + rnd() * 2.6,
        h: 4.4 + rnd() * 3.4,
        rot: rnd() * Math.PI,
        tone: rnd(),
      })
    }
  }
  return out
}

/** Citadel: main tower + annex. */
function Keep() {
  return (
    <group>
      <mesh position={[0, 16.4, 0]} material={KEEP_MAT} castShadow receiveShadow>
        <cylinderGeometry args={[6.2, 7.4, 26, 8]} />
      </mesh>
      <mesh position={[0, 33.6, 0]} material={ROOF_CITY} castShadow>
        <coneGeometry args={[9, 15, 8]} />
      </mesh>
      <mesh position={[9.5, 8.4, 3.5]} material={KEEP_MAT} castShadow receiveShadow>
        <boxGeometry args={[8, 10, 8]} />
      </mesh>
      <mesh position={[9.5, 15.4, 3.5]} material={ROOF_CITY} castShadow>
        <coneGeometry args={[6.4, 6.4, 4]} />
      </mesh>
    </group>
  )
}

/** Town landmark: small chapel with a steeple. */
function Chapel() {
  return (
    <group position={[0, 0, -2]}>
      <mesh position={[0, 8.4, 0]} material={KEEP_MAT} castShadow receiveShadow>
        <boxGeometry args={[8, 10, 12]} />
      </mesh>
      <mesh position={[0, 15.6, 0]} material={ROOF_TOWN} castShadow>
        <coneGeometry args={[6.2, 6, 4]} />
      </mesh>
      <mesh position={[0, 15, 7.4]} material={KEEP_MAT} castShadow>
        <boxGeometry args={[3, 16, 3]} />
      </mesh>
      <mesh position={[0, 25.4, 7.4]} material={ROOF_TOWN} castShadow>
        <coneGeometry args={[2.6, 7, 4]} />
      </mesh>
    </group>
  )
}

/** Port landmark: two piers, a lighthouse and a dockside crate. */
function Harbor({ seed }: { seed: number }) {
  const rot = useMemo(() => ((hashString(`h${seed}`) % 1000) / 1000) * Math.PI * 2, [seed])
  return (
    <group rotation-y={rot}>
      <mesh position={[0, 3.2, 24]} material={WOOD_MAT} castShadow receiveShadow>
        <boxGeometry args={[7, 1.6, 26]} />
      </mesh>
      <mesh position={[5, 3.2, 16]} material={WOOD_MAT} castShadow receiveShadow>
        <boxGeometry args={[5, 1.6, 14]} />
      </mesh>
      <mesh position={[3, 6, 21]} material={WOOD_MAT} castShadow>
        <boxGeometry args={[3.4, 3.4, 3.4]} />
      </mesh>
      {/* lighthouse */}
      <mesh position={[-14, 11.5, 14]} material={LIGHTHOUSE_MAT} castShadow>
        <cylinderGeometry args={[2.4, 3.2, 16, 8]} />
      </mesh>
      <mesh position={[-14, 21, 14]} material={WOOD_MAT} castShadow>
        <cylinderGeometry args={[3, 2.4, 3, 8]} />
      </mesh>
      <mesh position={[-14, 24.4, 14]} material={ROOF_PORT} castShadow>
        <coneGeometry args={[2.6, 4, 8]} />
      </mesh>
    </group>
  )
}

/** Low-poly ring wall (open cylinder) with towers; towns get a lower timber-height ring. */
function WallRing({ kind, roofMat }: { kind: City['kind']; roofMat: THREE.Material }) {
  const isCity = kind === 'city'
  const towers = useMemo(() => {
    const rnd = mulberry32(0xbeef + (isCity ? 11 : 3))
    const count = isCity ? 5 : 4
    const offset = rnd() * Math.PI
    return Array.from({ length: count }, (_, i) => {
      const a = offset + (i / count) * Math.PI * 2
      return { x: Math.cos(a) * 26, z: Math.sin(a) * 26, rot: -a }
    })
  }, [isCity])

  return (
    <group>
      <mesh position={[0, 6.6, 0]} material={WALL_STONE} castShadow receiveShadow>
        <cylinderGeometry args={[26, 26.6, isCity ? 6.4 : 4.2, isCity ? 12 : 9, 1, true]} />
      </mesh>
      {towers.map((t, i) => (
        <group key={i} position={[t.x, 3.4, t.z]} rotation-y={t.rot}>
          <mesh position={[0, 4.6, 0]} material={WALL_STONE} castShadow>
            <cylinderGeometry args={[3.4, 3.9, 9.2, 6]} />
          </mesh>
          <mesh position={[0, 11, 0]} material={roofMat} castShadow>
            <coneGeometry args={[4.6, 5, 6]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
