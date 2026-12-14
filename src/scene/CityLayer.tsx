import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { CITY_SCALE } from '../map/types'
import type { City } from '../map/types'
import { hashString, mulberry32 } from '../map/util'
import { reliefHeight } from '../map/terrain'
import { useEditor } from '../store/editor'
import { beginDragTarget } from './dragState'
import { CityOutskirts } from './CityOutskirts'

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1)

/** Camera distance past which settlements drop to the silhouette-only model. */
const DETAIL_DIST = 2400

/** Scratch vector for the per-frame camera distance test. */
const tmpVec = new THREE.Vector3()

/** Triangular-prism gable roof, unit-sized in X/Y/Z. */
const GABLE_GEO = (() => {
  const shape = new THREE.Shape()
  shape.moveTo(-0.5, 0)
  shape.lineTo(0.5, 0)
  shape.lineTo(0, 1)
  shape.closePath()
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1,
    bevelEnabled: false,
    steps: 1,
  })
  geo.translate(0, 0, -0.5)
  geo.computeVertexNormals()
  return geo
})()

/** Arched gate wall: a stone slab with a round-headed opening cut through it. */
const ARCH_WALL_GEO = (() => {
  const shape = new THREE.Shape()
  shape.moveTo(-11, 0)
  shape.lineTo(11, 0)
  shape.lineTo(11, 12)
  shape.lineTo(-11, 12)
  shape.closePath()

  const hole = new THREE.Path()
  hole.moveTo(-3, 0)
  hole.lineTo(-3, 5)
  hole.absarc(0, 5, 3, Math.PI, 0, true)
  hole.lineTo(3, 0)
  hole.closePath()
  shape.holes.push(hole)

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 4,
    bevelEnabled: false,
    steps: 1,
  })
  geo.translate(0, 0, -2)
  geo.computeVertexNormals()
  return geo
})()

/**
 * Square wall ring for a commandery seat (county): 26×26 outer, 3-thick walls,
 * 7 tall, with a gate gap on the south side. Extruded in XY then laid flat so
 * the extrusion becomes height.
 */
const COUNTY_RING_GEO = (() => {
  const o = 13
  const i = 10
  const g = 3.2
  const shape = new THREE.Shape()
  shape.moveTo(-g, -o)
  shape.lineTo(-o, -o)
  shape.lineTo(-o, o)
  shape.lineTo(o, o)
  shape.lineTo(o, -o)
  shape.lineTo(g, -o)
  shape.lineTo(g, -i)
  shape.lineTo(i, -i)
  shape.lineTo(i, i)
  shape.lineTo(-i, i)
  shape.lineTo(-i, -i)
  shape.lineTo(-g, -i)
  shape.closePath()

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 7,
    bevelEnabled: false,
    steps: 1,
  })
  geo.rotateX(-Math.PI / 2)
  geo.computeVertexNormals()
  return geo
})()

/** Shared materials for the instanced county layer (roof tint comes from instanceColor). */
const COUNTY_ROOF_MAT = new THREE.MeshStandardMaterial({
  color: '#ffffff',
  roughness: 0.72,
  flatShading: true,
})
const COUNTY_SEL_MAT = new THREE.MeshBasicMaterial({
  color: '#ffc23d',
  transparent: true,
  opacity: 0.9,
  side: THREE.DoubleSide,
})
const COUNTY_SEL_RING_GEO = new THREE.RingGeometry(38, 47, 48)

const PLINTH_MAT = new THREE.MeshStandardMaterial({ color: '#9a8464', roughness: 0.92, flatShading: true })
const PLINTH_LIGHT = new THREE.MeshStandardMaterial({ color: '#b5a17e', roughness: 0.9, flatShading: true })
const WALL_STONE = new THREE.MeshStandardMaterial({
  color: '#b3a488',
  roughness: 0.9,
  flatShading: true,
  side: THREE.DoubleSide,
})
const WALL_DARK = new THREE.MeshStandardMaterial({ color: '#8f7d61', roughness: 0.95, flatShading: true })
const HOUSE_A = new THREE.MeshStandardMaterial({ color: '#e9dab6', roughness: 0.88 })
const HOUSE_B = new THREE.MeshStandardMaterial({ color: '#dcc9a2', roughness: 0.88 })
const HOUSE_C = new THREE.MeshStandardMaterial({ color: '#cdb98f', roughness: 0.88 })
const WOOD_MAT = new THREE.MeshStandardMaterial({ color: '#6e5238', roughness: 0.95, flatShading: true })
const DARK_WOOD_MAT = new THREE.MeshStandardMaterial({ color: '#4a3423', roughness: 0.96 })
const SAIL_MAT = new THREE.MeshStandardMaterial({ color: '#ece2c8', roughness: 0.9, side: THREE.DoubleSide })
const WINDOW_MAT = new THREE.MeshStandardMaterial({ color: '#3a2b1d', roughness: 0.8 })
const DOOR_MAT = new THREE.MeshStandardMaterial({ color: '#4a3423', roughness: 0.9 })
const IRON_MAT = new THREE.MeshStandardMaterial({ color: '#4a4640', roughness: 0.65, metalness: 0.35 })
const FOLIAGE_BOX_MAT = new THREE.MeshStandardMaterial({ color: '#4f7a46', roughness: 0.95 })
const LIGHTHOUSE_MAT = new THREE.MeshStandardMaterial({ color: '#f2ead6', roughness: 0.8 })
const LANTERN_MAT = new THREE.MeshStandardMaterial({
  color: '#ffd98a',
  emissive: '#ff9d2e',
  emissiveIntensity: 1.3,
  roughness: 0.4,
})

interface HouseSpec {
  x: number
  z: number
  w: number
  h: number
  d: number
  rot: number
  tone: number
  chimney: boolean
  awning: boolean
}

export function CityLayer() {
  const cities = useEditor((s) => s.doc.cities)
  const selection = useEditor((s) => s.selection)
  const selectedCityIds = useEditor((s) => s.selectedCityIds)

  return (
    <group>
      {cities.map((city) =>
        city.kind === 'county' ? null : (
          <CityModel
            key={city.id}
            city={city}
            selected={
              (selection?.type === 'city' && selection.id === city.id) || selectedCityIds.includes(city.id)
            }
            preview={false}
          />
        ),
      )}
      {/* County seats are numerous and tiny: one instanced draw call each. */}
      <CountyLayer />
    </group>
  )
}

/** Ghost copy of a city at the cursor while the City tool is active. */
export function CityPreview() {
  const tool = useEditor((s) => s.tool)
  const cursor = useEditor((s) => s.cursor)
  const kind = useEditor((s) => s.cityKind)
  const size = useEditor((s) => s.citySize)
  const color = useEditor((s) => s.cityColor)

  if (tool !== 'city') return null
  return <CityPreviewInner cursor={cursor} kind={kind} size={size} color={color} />
}

function CityPreviewInner({
  cursor,
  kind,
  size,
  color,
}: {
  cursor: { x: number; z: number }
  kind: City['kind']
  size: number
  color: string
}) {
  const city = useMemo<City>(
    () => ({
      id: 'city_preview',
      name: '',
      x: cursor.x,
      z: cursor.z,
      kind,
      size,
      color,
    }),
    [cursor.x, cursor.z, kind, size, color],
  )

  const group = useRef<THREE.Group>(null)

  useLayoutEffect(() => {
    const root = group.current
    if (!root) return
    const clones: THREE.Material[] = []
    root.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (!mesh.isMesh || !mesh.material) return
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      const cloned = materials.map((material) => {
        const copy = material.clone()
        copy.transparent = true
        copy.opacity = 0.45
        copy.depthWrite = false
        return copy
      })
      mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0]
      mesh.raycast = () => {}
      clones.push(...cloned)
    })
    return () => clones.forEach((material) => material.dispose())
  }, [kind, size, color])

  return (
    <group ref={group}>
      <CityModel city={city} selected={false} preview />
      <mesh
        rotation-x={-Math.PI / 2}
        position={[cursor.x, reliefHeight(cursor.x, cursor.z, useEditor.getState().doc.world) + 5.2, cursor.z]}
        raycast={() => null}
      >
        <ringGeometry args={[36 * size * 1.3, 44 * size * 1.3, 48]} />
        <meshBasicMaterial color="#4fd1c5" transparent opacity={0.65} side={2} depthWrite={false} />
      </mesh>
    </group>
  )
}

function CityModel({
  city,
  selected,
  preview,
}: {
  city: City
  selected: boolean
  preview: boolean
}) {
  const seed = useMemo(() => hashString(city.id), [city.id])
  const houses = useMemo(
    () => (city.kind === 'county' ? [] : buildHouses(seed, city.kind)),
    [seed, city.kind],
  )
  const ringRef = useRef<THREE.Mesh>(null)

  /* Gentle pulse on the selection ring so the active city reads at a glance. */
  useFrame(({ clock }) => {
    const ring = ringRef.current
    if (!ring) return
    const material = ring.material as THREE.MeshBasicMaterial
    material.opacity = 0.6 + Math.sin(clock.elapsedTime * 4) * 0.28
  })
  const roofMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: city.color,
        roughness: 0.72,
        flatShading: true,
      }),
    [city.color],
  )
  useEffect(() => () => roofMat.dispose(), [roofMat])

  const world = useEditor((s) => s.doc.world)
  const groundY = useMemo(
    () => reliefHeight(city.x, city.z, world),
    [city.x, city.z, world],
  )

  /**
   * Detail tier: a full settlement is ~150 meshes, so once the camera is more
   * than DETAIL_DIST away we swap to the silhouette-only variant (plinth, wall,
   * keep and three simple houses). Keeps dense historical maps at 40+ FPS.
   */
  const [detailed, setDetailed] = useState(true)
  const detailedRef = useRef(true)
  const showDetail = detailed || preview
  useFrame(({ camera }) => {
    const next = camera.position.distanceTo(tmpVec.set(city.x, groundY + 30, city.z)) < DETAIL_DIST
    if (next !== detailedRef.current) {
      detailedRef.current = next
      setDetailed(next)
    }
  })

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return
    const store = useEditor.getState()
    // While a march is armed, every click picks the destination on the ground.
    if (store.marchLeaderId) return
    if (store.tool === 'select') {
      e.stopPropagation()
      if (e.shiftKey) {
        // Shift toggles multi-selection; drag stays disabled for that gesture.
        store.toggleCitySelection(city.id)
      } else {
        store.clearCitySelection()
        store.setSelection({ type: 'city', id: city.id })
        beginDragTarget({ kind: 'city', id: city.id })
      }
    } else if (store.tool === 'road') {
      e.stopPropagation()
      store.roadClick(city.id)
    }
  }

  // A click landing on the city must never reach the ground: the ground's
  // onClick would clear the selection again (select) or cancel the pending
  // road endpoint (road tool). Drags keep the pointerdown selection.
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    const store = useEditor.getState()
    if (store.tool === 'select') {
      e.stopPropagation()
      if (e.delta > 4 || e.shiftKey) return
      store.clearCitySelection()
      store.setSelection({ type: 'city', id: city.id })
    } else if (store.tool === 'road') {
      e.stopPropagation()
    }
  }

  // Commandery seats render through the instanced CountyLayer; the tool preview
  // and the far detail tier share the same three-mesh walled model, which keeps
  // a 139-city map to a few hundred draw calls instead of several thousand.
  if (city.kind === 'county' || (!showDetail && city.kind !== 'pass')) {
    return (
      <>
        <CountySeatModel
          city={city}
          groundY={groundY}
          roofMat={roofMat}
          selected={selected}
          preview={preview}
          hit={city.kind === 'county'}
          onPointerDown={onPointerDown}
          onClick={onClick}
        />
      </>
    )
  }

  return (
    <>
      <group position={[city.x, groundY, city.z]} scale={city.size * CITY_SCALE} rotation-y={THREE.MathUtils.degToRad(city.rot ?? 0)}>
        {city.kind === 'pass' ? (
          <PassFortress roofMat={roofMat} />
        ) : (
          <>
            <Plinth />

            {(showDetail ? houses : houses.slice(0, 3)).map((house, i) =>
              showDetail ? (
                <House key={i} spec={house} roofMat={roofMat} />
              ) : (
                <HouseFar key={i} spec={house} roofMat={roofMat} />
              ),
            )}

            {city.kind === 'city' && <Keep roofMat={roofMat} />}
            {city.kind === 'town' && <Chapel roofMat={roofMat} />}
            {city.kind === 'port' && <Harbor roofMat={roofMat} />}

            {city.kind !== 'port' && <WallRing kind={city.kind} roofMat={roofMat} />}
            {showDetail && <CityDetails kind={city.kind} seed={seed} />}
          </>
        )}

        {!preview && (
          <mesh position={[0, 24, 0]} onPointerDown={onPointerDown} onClick={onClick}>
            <sphereGeometry args={[62, 10, 10]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
          </mesh>
        )}
      </group>

      {!preview && city.kind !== 'pass' && <CityOutskirts city={city} world={world} />}

      {!preview && selected && (
        <mesh ref={ringRef} rotation-x={-Math.PI / 2} position={[city.x, groundY + 5.8, city.z]}>
          <ringGeometry args={[38 * city.size * CITY_SCALE, 47 * city.size * CITY_SCALE, 48]} />
          <meshBasicMaterial color="#ffc23d" transparent opacity={0.9} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* The name label itself is drawn by the SceneLabels overlay. */}
    </>
  )
}

/**
 * A single commandery seat: square wall ring with a south gate, one hall and a
 * gable roof — three meshes so dense historical maps stay readable and cheap.
 */
function CountySeatModel({
  city,
  groundY,
  roofMat,
  selected,
  preview,
  hit = true,
  onPointerDown,
  onClick,
}: {
  city: City
  groundY: number
  roofMat: THREE.Material
  selected: boolean
  preview: boolean
  /** Render the invisible pick sphere; the far tier picks off the walls instead. */
  hit?: boolean
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void
  onClick: (e: ThreeEvent<MouseEvent>) => void
}) {
  const s = city.size * CITY_SCALE
  return (
    <>
      <group position={[city.x, groundY, city.z]} scale={s} rotation-y={THREE.MathUtils.degToRad(city.rot ?? 0)}>
        <mesh
          geometry={COUNTY_RING_GEO}
          material={WALL_STONE}
          castShadow
          receiveShadow
          onPointerDown={onPointerDown}
          onClick={onClick}
        />
        <mesh
          geometry={UNIT_BOX}
          material={PLINTH_LIGHT}
          position={[0, 3.6, -1]}
          scale={[14, 7.2, 13]}
          castShadow
          receiveShadow
          onPointerDown={onPointerDown}
          onClick={onClick}
        />
        <mesh
          geometry={GABLE_GEO}
          material={roofMat}
          position={[0, 7.2, -1]}
          scale={[16, 5, 15]}
          castShadow
          onPointerDown={onPointerDown}
          onClick={onClick}
        />

        {!preview && hit && (
          <mesh position={[0, 20, 0]} onPointerDown={onPointerDown} onClick={onClick}>
            <sphereGeometry args={[46, 8, 8]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
          </mesh>
        )}
      </group>

      {!preview && selected && (
        <mesh rotation-x={-Math.PI / 2} position={[city.x, groundY + 5.8, city.z]}>
          <ringGeometry args={[38 * s, 47 * s, 48]} />
          <meshBasicMaterial color="#ffc23d" transparent opacity={0.9} side={THREE.DoubleSide} />
        </mesh>
      )}
    </>
  )
}

/**
 * Instanced county seats. All counties share three geometries (wall / hall /
 * roof) plus an instanced selection ring, so a 100-city historical map costs
 * four extra draw calls instead of ~400 meshes.
 */
function CountyLayer() {
  const cities = useEditor((s) => s.doc.cities)
  const world = useEditor((s) => s.doc.world)
  const selection = useEditor((s) => s.selection)
  const selectedCityIds = useEditor((s) => s.selectedCityIds)

  const counties = useMemo(() => cities.filter((c) => c.kind === 'county'), [cities])
  const selectedSet = useMemo(() => {
    const set = new Set(selectedCityIds)
    if (selection?.type === 'city') set.add(selection.id)
    return set
  }, [selection, selectedCityIds])

  const wallRef = useRef<THREE.InstancedMesh>(null)
  const hallRef = useRef<THREE.InstancedMesh>(null)
  const roofRef = useRef<THREE.InstancedMesh>(null)
  const ringRef = useRef<THREE.InstancedMesh>(null)

  useFrame(({ clock }) => {
    const ring = ringRef.current
    if (!ring || ring.count === 0) return
    const material = ring.material as THREE.MeshBasicMaterial
    material.opacity = 0.6 + Math.sin(clock.elapsedTime * 4) * 0.28
  })

  useLayoutEffect(() => {
    const wall = wallRef.current
    const hall = hallRef.current
    const roof = roofRef.current
    const ring = ringRef.current
    if (!wall || !hall || !roof || !ring) return

    const count = counties.length
    wall.count = count
    hall.count = count
    roof.count = count
    ring.count = count

    const dummy = new THREE.Object3D()
    counties.forEach((city, index) => {
      const y = reliefHeight(city.x, city.z, world)
      const s = city.size * CITY_SCALE
      const rot = THREE.MathUtils.degToRad(city.rot ?? 0)

      dummy.position.set(city.x, y, city.z)
      dummy.rotation.set(0, rot, 0)
      dummy.scale.setScalar(s)
      dummy.updateMatrix()
      wall.setMatrixAt(index, dummy.matrix)

      dummy.position.set(city.x, y + 3.6 * s, city.z - 1 * s)
      dummy.scale.set(14 * s, 7.2 * s, 13 * s)
      dummy.updateMatrix()
      hall.setMatrixAt(index, dummy.matrix)

      dummy.position.set(city.x, y + 7.2 * s, city.z - 1 * s)
      dummy.scale.set(16 * s, 5 * s, 15 * s)
      dummy.updateMatrix()
      roof.setMatrixAt(index, dummy.matrix)
      roof.setColorAt(index, new THREE.Color(city.color))

      const selected = selectedSet.has(city.id)
      dummy.position.set(city.x, y + 5.8, city.z)
      dummy.rotation.set(-Math.PI / 2, 0, 0)
      dummy.scale.setScalar(selected ? s : 0)
      dummy.updateMatrix()
      ring.setMatrixAt(index, dummy.matrix)
    })

    wall.instanceMatrix.needsUpdate = true
    hall.instanceMatrix.needsUpdate = true
    roof.instanceMatrix.needsUpdate = true
    ring.instanceMatrix.needsUpdate = true
    if (roof.instanceColor) roof.instanceColor.needsUpdate = true
  }, [counties, world, selectedSet])

  // Counties are numerous, so pick straight off the instanced meshes.
  const pickCity = (instanceId: number | undefined): City | null =>
    instanceId != null ? (counties[instanceId] ?? null) : null

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return
    const city = pickCity(e.instanceId)
    if (!city) return
    const store = useEditor.getState()
    // While a march is armed, every click picks the destination on the ground.
    if (store.marchLeaderId) return
    if (store.tool === 'select') {
      e.stopPropagation()
      if (e.shiftKey) {
        store.toggleCitySelection(city.id)
      } else {
        store.clearCitySelection()
        store.setSelection({ type: 'city', id: city.id })
        beginDragTarget({ kind: 'city', id: city.id })
      }
    } else if (store.tool === 'road') {
      e.stopPropagation()
      store.roadClick(city.id)
    }
  }

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    const city = pickCity(e.instanceId)
    if (!city) return
    const store = useEditor.getState()
    if (store.marchLeaderId) return
    if (store.tool === 'select') {
      e.stopPropagation()
      if (e.delta > 4 || e.shiftKey) return
      store.clearCitySelection()
      store.setSelection({ type: 'city', id: city.id })
    } else if (store.tool === 'road') {
      e.stopPropagation()
    }
  }

  if (counties.length === 0) return null

  return (
    <group>
      <instancedMesh
        key={`wall-${counties.length}`}
        ref={wallRef}
        args={[COUNTY_RING_GEO, WALL_STONE, counties.length]}
        castShadow
        receiveShadow
        onPointerDown={onPointerDown}
        onClick={onClick}
      />
      <instancedMesh
        key={`hall-${counties.length}`}
        ref={hallRef}
        args={[UNIT_BOX, PLINTH_LIGHT, counties.length]}
        castShadow
        receiveShadow
        onPointerDown={onPointerDown}
        onClick={onClick}
      />
      <instancedMesh
        key={`roof-${counties.length}`}
        ref={roofRef}
        args={[GABLE_GEO, COUNTY_ROOF_MAT, counties.length]}
        castShadow
        onPointerDown={onPointerDown}
        onClick={onClick}
      />
      <instancedMesh
        key={`ring-${counties.length}`}
        ref={ringRef}
        args={[COUNTY_SEL_RING_GEO, COUNTY_SEL_MAT, counties.length]}
        raycast={() => null}
      />
    </group>
  )
}

function Plinth() {
  return (
    <group>
      <mesh position={[0, 0.45, 0]} material={WALL_DARK} castShadow receiveShadow>
        <cylinderGeometry args={[35.5, 36.5, 0.9, 10]} />
      </mesh>
      <mesh position={[0, 2.2, 0]} material={PLINTH_MAT} castShadow receiveShadow>
        <cylinderGeometry args={[31, 34, 4.4, 10]} />
      </mesh>
      <mesh position={[0, 4.65, 0]} material={PLINTH_LIGHT} castShadow receiveShadow>
        <cylinderGeometry args={[28, 30.5, 1.5, 10]} />
      </mesh>
      <mesh position={[0, 5.42, 0]} material={WALL_DARK} receiveShadow>
        <cylinderGeometry args={[27.8, 28.2, 0.18, 10]} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          geometry={UNIT_BOX}
          material={i % 2 === 0 ? PLINTH_LIGHT : PLINTH_MAT}
          position={[0, 0.55 + i * 0.48, 32 + i * 1.15]}
          scale={[13 - i * 2.2, 0.8, 2.1]}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  )
}

function House({ spec, roofMat }: { spec: HouseSpec; roofMat: THREE.Material }) {
  const bodyMat = spec.tone > 0.62 ? HOUSE_A : spec.tone > 0.3 ? HOUSE_B : HOUSE_C
  const roofHeight = spec.h * 0.52
  const baseY = 0.55
  return (
    <group position={[spec.x, 5.4, spec.z]} rotation-y={spec.rot}>
      <mesh geometry={UNIT_BOX} material={WALL_DARK} position={[0, baseY * 0.5, 0]} scale={[spec.w * 1.06, baseY, spec.d * 1.06]} castShadow receiveShadow />
      <mesh geometry={UNIT_BOX} material={bodyMat} position={[0, baseY + spec.h / 2, 0]} scale={[spec.w, spec.h, spec.d]} castShadow receiveShadow />
      <mesh geometry={GABLE_GEO} material={roofMat} position={[0, baseY + spec.h, 0]} scale={[spec.w * 1.18, roofHeight, spec.d * 1.18]} castShadow />
      <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[0, baseY + spec.h + roofHeight, 0]} scale={[0.5, 0.3, spec.d * 1.2]} castShadow />

      {spec.chimney && (
        <group position={[spec.w * 0.28, baseY + spec.h + roofHeight * 0.55, -spec.d * 0.18]}>
          <mesh geometry={UNIT_BOX} material={WALL_DARK} scale={[1.05, 3.2, 1.05]} castShadow />
          <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[0, 1.7, 0]} scale={[1.45, 0.28, 1.45]} castShadow />
        </group>
      )}

      <mesh geometry={UNIT_BOX} material={DOOR_MAT} position={[0, baseY + 1.6, spec.d / 2 + 0.04]} scale={[1.6, 3.2, 0.18]} />
      <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[0, baseY + 3.25, spec.d / 2 + 0.05]} scale={[2.1, 0.28, 0.22]} />
      <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[-spec.w * 0.29, baseY + spec.h * 0.58, spec.d / 2 + 0.04]} scale={[0.95, 1.25, 0.16]} />
      <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[spec.w * 0.29, baseY + spec.h * 0.58, spec.d / 2 + 0.04]} scale={[0.95, 1.25, 0.16]} />
      <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[-spec.w / 2 - 0.04, baseY + spec.h * 0.5, 0]} scale={[0.16, 1.15, 1.3]} />
      <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[spec.w / 2 + 0.04, baseY + spec.h * 0.5, 0]} scale={[0.16, 1.15, 1.3]} />

      <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[-spec.w * 0.39, baseY + spec.h * 0.48, spec.d / 2 + 0.05]} scale={[0.26, spec.h * 0.86, 0.14]} />
      <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[spec.w * 0.39, baseY + spec.h * 0.48, spec.d / 2 + 0.05]} scale={[0.26, spec.h * 0.86, 0.14]} />
      <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[0, baseY + spec.h * 0.78, spec.d / 2 + 0.05]} scale={[spec.w, 0.24, 0.14]} />

      {spec.awning && (
        <group position={[0, baseY + spec.h * 0.46, spec.d / 2 + 0.55]}>
          <mesh geometry={UNIT_BOX} material={roofMat} position={[0, 0.4, 0.35]} rotation-x={-0.35} scale={[spec.w * 0.55, 0.18, 1.45]} castShadow />
          <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[-spec.w * 0.26, 0, 0.55]} scale={[0.18, 1.2, 0.18]} />
          <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[spec.w * 0.26, 0, 0.55]} scale={[0.18, 1.2, 0.18]} />
        </group>
      )}

      <mesh geometry={UNIT_BOX} material={FOLIAGE_BOX_MAT} position={[-spec.w * 0.29, baseY + spec.h * 0.42, spec.d / 2 + 0.16]} scale={[1.15, 0.45, 0.45]} />
    </group>
  )
}

/**
 * Three-mesh house used by the far detail tier: base, body and roof only.
 * Windows, chimneys and awnings are invisible at that range anyway.
 */
function HouseFar({ spec, roofMat }: { spec: HouseSpec; roofMat: THREE.Material }) {
  const bodyMat = spec.tone > 0.62 ? HOUSE_A : spec.tone > 0.3 ? HOUSE_B : HOUSE_C
  const roofHeight = spec.h * 0.52
  const baseY = 0.55
  return (
    <group position={[spec.x, 5.4, spec.z]} rotation-y={spec.rot}>
      <mesh geometry={UNIT_BOX} material={WALL_DARK} position={[0, baseY * 0.5, 0]} scale={[spec.w * 1.06, baseY, spec.d * 1.06]} castShadow receiveShadow />
      <mesh geometry={UNIT_BOX} material={bodyMat} position={[0, baseY + spec.h / 2, 0]} scale={[spec.w, spec.h, spec.d]} castShadow receiveShadow />
      <mesh geometry={GABLE_GEO} material={roofMat} position={[0, baseY + spec.h, 0]} scale={[spec.w * 1.18, roofHeight, spec.d * 1.18]} castShadow />
    </group>
  )
}

function LampPost({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh geometry={UNIT_BOX} material={IRON_MAT} position={[0, 4.6, 0]} scale={[0.42, 9.2, 0.42]} castShadow />
      <mesh geometry={UNIT_BOX} material={IRON_MAT} position={[0, 9.1, 0.55]} scale={[0.28, 0.28, 1.3]} />
      <mesh geometry={UNIT_BOX} material={LANTERN_MAT} position={[0, 8.45, 1.1]} scale={[1.05, 1.7, 1.05]} castShadow />
      <mesh geometry={UNIT_BOX} material={IRON_MAT} position={[0, 9.4, 1.1]} scale={[1.45, 0.22, 1.45]} castShadow />
      <mesh geometry={UNIT_BOX} material={IRON_MAT} position={[0, 7.55, 1.1]} scale={[1.45, 0.22, 1.45]} />
    </group>
  )
}

function Barrel({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh material={WOOD_MAT} position={[0, 1.2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.05, 1.2, 2.4, 10]} />
      </mesh>
      {[0.55, 1.85].map((y) => (
        <mesh key={y} material={IRON_MAT} position={[0, y, 0]}>
          <cylinderGeometry args={[1.13, 1.13, 0.16, 10]} />
        </mesh>
      ))}
    </group>
  )
}

function Crate({ x, z, rot = 0 }: { x: number; z: number; rot?: number }) {
  return (
    <group position={[x, 0, z]} rotation-y={rot}>
      <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[0, 1.1, 0]} scale={[2.2, 2.2, 2.2]} castShadow receiveShadow />
      <mesh geometry={UNIT_BOX} material={DARK_WOOD_MAT} position={[0, 1.1, 1.12]} scale={[2.25, 0.28, 0.08]} />
      <mesh geometry={UNIT_BOX} material={DARK_WOOD_MAT} position={[0, 1.1, 1.12]} scale={[0.28, 2.25, 0.08]} />
    </group>
  )
}

/** Small props that make the settlement feel lived-in. */
function CityDetails({ kind, seed }: { kind: City['kind']; seed: number }) {
  const props = useMemo(() => {
    const rnd = mulberry32(seed ^ 0x33a1)
    return {
      barrels: [
        { x: -23.5, z: -4 + rnd() * 2 },
        { x: -22, z: -6 + rnd() * 2 },
        { x: 23.5, z: -3.5 + rnd() * 2 },
      ],
      crates: [
        { x: 22.5, z: -6.5, rot: rnd() * 0.8 },
        { x: 24.2, z: -4.8, rot: rnd() * 0.8 },
        { x: -24.5, z: -7, rot: rnd() * 0.8 },
      ],
    }
  }, [seed])

  return (
    <group position={[0, 5.4, 0]}>
      {[0, 1, 2, 3].map((i) => {
        const angle = (i / 4) * Math.PI * 2
        return <LampPost key={i} x={Math.cos(angle) * 29} z={Math.sin(angle) * 29} />
      })}
      {props.barrels.map((barrel, i) => (
        <Barrel key={`b${i}`} x={barrel.x} z={barrel.z} />
      ))}
      {props.crates.map((crate, i) => (
        <Crate key={`c${i}`} x={crate.x} z={crate.z} rot={crate.rot} />
      ))}
      {kind === 'port' && <Barrel x={8} z={20} />}
    </group>
  )
}

/** Two rows of buildings flanking a main street along X. */
function buildHouses(seed: number, kind: City['kind']): HouseSpec[] {
  const rnd = mulberry32(seed ^ 0x77aa)
  const perRow = (kind === 'town' ? 3 : 4) + Math.floor(rnd() * 2)
  const out: HouseSpec[] = []
  for (let row = 0; row < 2; row++) {
    const side = row === 0 ? 1 : -1
    for (let i = 0; i < perRow; i++) {
      const t = perRow === 1 ? 0.5 : i / (perRow - 1)
      out.push({
        x: (t - 0.5) * 46 + (rnd() - 0.5) * 4,
        z: side * (10.5 + rnd() * 8),
        w: 5.2 + rnd() * 3.2,
        h: 6.5 + rnd() * 7.5,
        d: 5.2 + rnd() * 3,
        rot: (rnd() - 0.5) * 0.16,
        tone: rnd(),
        chimney: rnd() > 0.32,
        awning: rnd() > 0.62,
      })
    }
  }
  if (kind === 'city') {
    const n = 3 + Math.floor(rnd() * 3)
    for (let i = 0; i < n; i++) {
      const angle = rnd() * Math.PI * 2
      const dist = 18 + rnd() * 7
      out.push({
        x: Math.cos(angle) * dist,
        z: Math.sin(angle) * dist,
        w: 4.4 + rnd() * 2.6,
        h: 4.4 + rnd() * 3.4,
        d: 4.4 + rnd() * 2.4,
        rot: rnd() * Math.PI,
        tone: rnd(),
        chimney: rnd() > 0.45,
        awning: rnd() > 0.7,
      })
    }
  }
  return out
}

function Crenellations({
  width,
  depth,
  y,
  scale = 1,
}: {
  width: number
  depth: number
  y: number
  scale?: number
}) {
  const items = useMemo(() => {
    const out: { x: number; z: number; rot: number }[] = []
    const countX = Math.max(2, Math.round(width / 3))
    const countZ = Math.max(2, Math.round(depth / 3))
    for (let i = 0; i < countX; i++) {
      const x = -width / 2 + ((i + 0.5) * width) / countX
      out.push({ x, z: depth / 2, rot: 0 }, { x, z: -depth / 2, rot: 0 })
    }
    for (let i = 0; i < countZ; i++) {
      const z = -depth / 2 + ((i + 0.5) * depth) / countZ
      out.push({ x: width / 2, z, rot: Math.PI / 2 }, { x: -width / 2, z, rot: Math.PI / 2 })
    }
    return out
  }, [width, depth])

  return (
    <group>
      {items.map((item, i) => (
        <mesh
          key={i}
          geometry={UNIT_BOX}
          material={WALL_DARK}
          position={[item.x, y, item.z]}
          rotation-y={item.rot}
          scale={[1.7 * scale, 1.7 * scale, 1.15 * scale]}
          castShadow
        />
      ))}
    </group>
  )
}

function Banner({ x = 0, z = 0, y, color }: { x?: number; z?: number; y: number; color: THREE.Material }) {
  return (
    <group position={[x, y, z]}>
      <mesh geometry={UNIT_BOX} material={IRON_MAT} position={[0, 4.5, 0]} scale={[0.35, 9, 0.35]} castShadow />
      <mesh geometry={UNIT_BOX} material={color} position={[2, 7, 0]} scale={[3.8, 2, 0.16]} castShadow />
    </group>
  )
}

/** Citadel: crenellated keep, corner turrets and a banner. */
function Keep({ roofMat }: { roofMat: THREE.Material }) {
  return (
    <group position={[0, 5.4, -2]}>
      <mesh geometry={UNIT_BOX} material={WALL_STONE} position={[0, 11, 0]} scale={[14, 22, 14]} castShadow receiveShadow />
      <mesh geometry={UNIT_BOX} material={WALL_DARK} position={[0, 22.2, 0]} scale={[14.8, 0.7, 14.8]} castShadow />
      <Crenellations width={14.6} depth={14.6} y={23.3} />
      <mesh geometry={UNIT_BOX} material={WALL_STONE} position={[0, 26, 0]} scale={[9, 8, 9]} castShadow receiveShadow />
      <mesh geometry={UNIT_BOX} material={WALL_DARK} position={[0, 30.2, 0]} scale={[9.8, 0.7, 9.8]} castShadow />
      <Crenellations width={9.6} depth={9.6} y={31.1} scale={0.82} />

      <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[0, 12, 7.08]} scale={[1.2, 3, 0.2]} />
      <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[0, 18, 7.08]} scale={[1.2, 3, 0.2]} />
      <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[7.08, 14, 0]} scale={[0.2, 3, 1.2]} />
      <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[-7.08, 14, 0]} scale={[0.2, 3, 1.2]} />
      <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[0, 14, -7.08]} scale={[1.2, 3, 0.2]} />
      <mesh geometry={UNIT_BOX} material={DOOR_MAT} position={[0, 6, 7.08]} scale={[3.2, 5, 0.25]} />
      <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[0, 8.9, 7.12]} scale={[3.6, 0.4, 0.3]} />

      {/* corner buttresses */}
      {[
        [-6.4, -6.4],
        [6.4, -6.4],
        [-6.4, 6.4],
        [6.4, 6.4],
      ].map(([x, z], i) => (
        <mesh key={i} geometry={UNIT_BOX} material={WALL_DARK} position={[x, 5.6, z]} scale={[1.6, 11.2, 1.6]} castShadow />
      ))}

      {/* torches by the gate */}
      {[-3, 3].map((x) => (
        <group key={x} position={[x, 9.4, 7.4]}>
          <mesh geometry={UNIT_BOX} material={IRON_MAT} position={[0, -0.6, 0]} scale={[0.2, 1.3, 0.2]} />
          <mesh geometry={UNIT_BOX} material={LANTERN_MAT} scale={[0.7, 1.05, 0.7]} />
        </group>
      ))}

      {[
        [-8.4, -8.4],
        [8.4, -8.4],
        [-8.4, 8.4],
        [8.4, 8.4],
      ].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh material={WALL_STONE} position={[0, 9, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[2.7, 3.2, 18, 8]} />
          </mesh>
          <mesh material={roofMat} position={[0, 20.8, 0]} castShadow>
            <coneGeometry args={[3.7, 6, 8]} />
          </mesh>
          {i < 2 && <Banner y={24} color={roofMat} />}
        </group>
      ))}

      <group position={[12, 0, 2]}>
        <mesh geometry={UNIT_BOX} material={WALL_STONE} position={[0, 5, 0]} scale={[10, 10, 9]} castShadow receiveShadow />
        <mesh geometry={GABLE_GEO} material={roofMat} position={[0, 10, 0]} scale={[11.4, 4.6, 10.2]} castShadow />
        <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[0, 5.5, 4.56]} scale={[1.6, 2.4, 0.2]} />
        <Banner x={0} z={0} y={11} color={roofMat} />
      </group>

      <Banner y={32} color={roofMat} />
    </group>
  )
}

/** Town landmark: nave, bell tower, graveyard and weathervane. */
function Chapel({ roofMat }: { roofMat: THREE.Material }) {
  const buttresses = useMemo(
    () => [-6, -2, 2, 6].map((z) => ({ z })),
    [],
  )
  const graves = useMemo(
    () => [
      { x: -7.5, z: 10.5, rot: 0.15 },
      { x: -5.8, z: 12.2, rot: -0.2 },
      { x: -8.8, z: 12.8, rot: 0.3 },
      { x: -6.6, z: 14.2, rot: -0.1 },
    ],
    [],
  )

  return (
    <group position={[0, 5.4, -2]}>
      <mesh geometry={UNIT_BOX} material={WALL_STONE} position={[0, 4.5, 0]} scale={[10, 9, 16]} castShadow receiveShadow />
      <mesh geometry={GABLE_GEO} material={roofMat} position={[0, 9, 0]} scale={[11.6, 5.4, 17.5]} castShadow />
      <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[0, 4, 8.06]} scale={[3, 5, 0.25]} />

      {/* stone cross on the front gable */}
      <mesh geometry={UNIT_BOX} material={WALL_DARK} position={[0, 11.4, 8.15]} scale={[0.35, 2.4, 0.35]} castShadow />
      <mesh geometry={UNIT_BOX} material={WALL_DARK} position={[0, 11.9, 8.15]} scale={[1.5, 0.35, 0.35]} />

      {/* side buttresses and lancet windows */}
      {buttresses.map(({ z }) => (
        <group key={z}>
          <mesh geometry={UNIT_BOX} material={WALL_DARK} position={[5.3, 3.8, z]} scale={[1, 7.6, 1.3]} castShadow />
          <mesh geometry={UNIT_BOX} material={WALL_DARK} position={[-5.3, 3.8, z]} scale={[1, 7.6, 1.3]} castShadow />
        </group>
      ))}
      {[-4, 0, 4].map((z) => (
        <group key={z}>
          <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[5.06, 4.6, z]} scale={[0.2, 3.2, 1.5]} />
          <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[-5.06, 4.6, z]} scale={[0.2, 3.2, 1.5]} />
        </group>
      ))}

      <group position={[0, 0, 10.4]}>
        <mesh geometry={UNIT_BOX} material={WALL_STONE} position={[0, 9, 0]} scale={[4.6, 18, 4.6]} castShadow receiveShadow />
        <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[0, 13.5, 2.34]} scale={[2.2, 3.4, 0.2]} />
        <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[0, 13.5, -2.34]} scale={[2.2, 3.4, 0.2]} />
        <mesh material={IRON_MAT} position={[0, 16, 0]} castShadow>
          <cylinderGeometry args={[1.1, 0.8, 1.7, 8]} />
        </mesh>
        <mesh material={roofMat} position={[0, 21.4, 0]} rotation-y={Math.PI / 4} castShadow>
          <coneGeometry args={[3.6, 7, 4]} />
        </mesh>
        <mesh geometry={UNIT_BOX} material={IRON_MAT} position={[0, 27, 0]} scale={[0.25, 3.2, 0.25]} castShadow />
        <mesh geometry={UNIT_BOX} material={IRON_MAT} position={[0, 27.5, 0]} scale={[1.8, 0.25, 0.25]} castShadow />
      </group>

      <mesh position={[0, 12.2, 8.15]} rotation-x={Math.PI / 2} material={WINDOW_MAT}>
        <cylinderGeometry args={[1.5, 1.5, 0.25, 12]} />
      </mesh>

      {/* churchyard graves */}
      {graves.map((g, i) => (
        <group key={i} position={[g.x, 0, g.z]} rotation-y={g.rot}>
          <mesh geometry={UNIT_BOX} material={PLINTH_LIGHT} position={[0, 0.7, 0]} scale={[1.3, 1.4, 0.45]} castShadow />
          <mesh geometry={UNIT_BOX} material={PLINTH_LIGHT} position={[0, 1.6, 0]} scale={[1, 0.5, 0.4]} castShadow />
        </group>
      ))}
    </group>
  )
}

/** Port landmark: piers, warehouses, crane and a lighthouse. */
function Harbor({ roofMat }: { roofMat: THREE.Material }) {
  const posts = useMemo(() => Array.from({ length: 6 }, (_, i) => -12 + i * 5), [])

  return (
    <group position={[0, 5.4, 0]}>
      <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[0, 1, 26]} scale={[7, 2, 26]} castShadow receiveShadow />
      <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[7, 1, 18]} scale={[5, 2, 16]} castShadow receiveShadow />
      {posts.map((x) => (
        <mesh key={x} geometry={UNIT_BOX} material={WOOD_MAT} position={[x, 2.4, 38]} scale={[1.1, 3.2, 1.1]} castShadow />
      ))}

      <group position={[-12, 0, 8]}>
        <mesh geometry={UNIT_BOX} material={HOUSE_B} position={[0, 5, 0]} scale={[10, 10, 9]} castShadow receiveShadow />
        <mesh geometry={GABLE_GEO} material={roofMat} position={[0, 10, 0]} scale={[11.4, 4.6, 10.2]} castShadow />
        <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[0, 3, 4.56]} scale={[3, 4, 0.2]} />
      </group>

      <group position={[11, 0, 8]}>
        <mesh geometry={UNIT_BOX} material={HOUSE_C} position={[0, 4, 0]} scale={[8, 8, 8]} castShadow receiveShadow />
        <mesh geometry={GABLE_GEO} material={roofMat} position={[0, 8, 0]} scale={[9.2, 3.8, 9.1]} castShadow />
      </group>

      <group position={[14, 0, 14]}>
        <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[0, 9, 0]} scale={[1.2, 18, 1.2]} castShadow />
        <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[3.6, 17, 0]} rotation-z={-0.45} scale={[8, 1, 1]} castShadow />
        <mesh geometry={UNIT_BOX} material={IRON_MAT} position={[7.1, 9, 0]} scale={[0.25, 16, 0.25]} />
        <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[7.1, 2, 0]} scale={[2, 1.6, 2]} castShadow />
      </group>

      <group position={[-18, 0, 16]}>
        <mesh material={LIGHTHOUSE_MAT} position={[0, 10, 0]} castShadow>
          <cylinderGeometry args={[2.8, 3.8, 20, 8]} />
        </mesh>
        <mesh material={WALL_DARK} position={[0, 6, 0]} castShadow>
          <cylinderGeometry args={[3.56, 3.62, 2, 8]} />
        </mesh>
        <mesh material={WALL_DARK} position={[0, 13, 0]} castShadow>
          <cylinderGeometry args={[3.18, 3.24, 2, 8]} />
        </mesh>
        <mesh material={WALL_DARK} position={[0, 20.5, 0]} castShadow>
          <cylinderGeometry args={[4.1, 4.1, 1, 8]} />
        </mesh>
        <mesh material={LANTERN_MAT} position={[0, 23.4, 0]} castShadow>
          <cylinderGeometry args={[2.3, 2.3, 4.2, 8]} />
        </mesh>
        <mesh material={roofMat} position={[0, 26.8, 0]} castShadow>
          <coneGeometry args={[3.2, 4, 8]} />
        </mesh>
        <mesh material={IRON_MAT} position={[0, 29.4, 0]} scale={[0.2, 2.4, 0.2]} castShadow>
          <boxGeometry args={[1, 1, 1]} />
        </mesh>
      </group>

      <Banner x={-18} z={16} y={31} color={roofMat} />

      <Boat x={17} z={35} rot={0.45} roofMat={roofMat} />
      <Boat x={-11} z={41} rot={-0.55} roofMat={roofMat} />

      <Crate x={4} z={14} rot={0.3} />
      <Crate x={6.5} z={15.5} rot={0.9} />
      <Barrel x={-4} z={17} />
      <Barrel x={-6} z={18.5} />

      <group position={[7, 2, 13]}>
        <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[-1.4, 0.75, 0]} scale={[0.25, 1.5, 0.25]} castShadow />
        <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[1.4, 0.75, 0]} scale={[0.25, 1.5, 0.25]} castShadow />
        <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[0, 1.6, 0]} scale={[3.2, 0.2, 0.2]} castShadow />
        <mesh geometry={UNIT_BOX} material={WALL_DARK} position={[0, 0.6, 0]} scale={[2.6, 1.4, 0.1]} />
      </group>
    </group>
  )
}

/** Fishing boat: hull, deck, mast, sail and a small cabin. */
function Boat({ x, z, rot = 0, roofMat }: { x: number; z: number; rot?: number; roofMat: THREE.Material }) {
  return (
    <group position={[x, 0, z]} rotation-y={rot}>
      <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[0, 1, 0]} scale={[5, 2, 14]} castShadow receiveShadow />
      <mesh material={WOOD_MAT} position={[0, 1, 7.6]} rotation-x={Math.PI / 2} castShadow>
        <coneGeometry args={[2.5, 3, 4]} />
      </mesh>
      <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[0, 2.35, 0]} scale={[4.4, 0.5, 13]} castShadow />
      {[-5.5, 0, 5.5].map((pz) => (
        <mesh key={pz} geometry={UNIT_BOX} material={WOOD_MAT} position={[0, 3.1, pz]} scale={[4.9, 0.8, 0.6]} castShadow />
      ))}
      <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[0, 8.5, 0]} scale={[0.5, 12, 0.5]} castShadow />
      <mesh geometry={UNIT_BOX} material={SAIL_MAT} position={[0.06, 7.6, 0.4]} scale={[0.12, 6.4, 4.6]} castShadow />
      <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[0, 13.4, 0]} scale={[0.25, 0.7, 3.4]} castShadow />
      <mesh geometry={UNIT_BOX} material={HOUSE_C} position={[0, 3.6, -4.6]} scale={[3.2, 2.2, 3.4]} castShadow />
      <mesh geometry={GABLE_GEO} material={roofMat} position={[0, 4.7, -4.6]} scale={[3.8, 1.5, 4]} castShadow />
    </group>
  )
}

/** Mountain pass: fortified gate with an arched opening, twin towers and wing walls. */
function PassFortress({ roofMat }: { roofMat: THREE.Material }) {
  const barracks = useMemo(
    () => [
      { x: -20, z: 13, w: 9, h: 6, d: 8, pad: 10.5 },
      { x: 20, z: 13, w: 8, h: 5.5, d: 7, pad: 9.5 },
    ],
    [],
  )

  return (
    <group>
      {/* road bed running through the gate */}
      <mesh geometry={UNIT_BOX} material={WALL_DARK} position={[0, 0.35, 0]} scale={[10.5, 0.7, 46]} receiveShadow />

      {/* stone terrace */}
      <mesh geometry={UNIT_BOX} material={WALL_DARK} position={[0, 0.8, 0]} scale={[47, 1.6, 25]} castShadow receiveShadow />
      <mesh geometry={UNIT_BOX} material={WALL_STONE} position={[0, 1.62, 0]} scale={[45.6, 0.16, 23.6]} receiveShadow />

      {/* gate wall with arched opening */}
      <group position={[0, 1.7, 0]}>
        <mesh geometry={ARCH_WALL_GEO} material={WALL_STONE} castShadow receiveShadow />
        <mesh geometry={UNIT_BOX} material={WALL_DARK} position={[0, 12.35, 0]} scale={[22.4, 0.75, 4.5]} castShadow />
        <Crenellations width={21.6} depth={4} y={13.6} />

        {/* raised portcullis bars */}
        {[-2.2, -1.1, 0, 1.1, 2.2].map((x) => (
          <mesh key={x} geometry={UNIT_BOX} material={IRON_MAT} position={[x, 4.7, 1.35]} scale={[0.2, 4.6, 0.2]} />
        ))}
        {[2.9, 4.7, 6.5].map((y) => (
          <mesh key={y} geometry={UNIT_BOX} material={IRON_MAT} position={[0, y, 1.35]} scale={[4.9, 0.18, 0.18]} />
        ))}

        {/* oak gate doors with iron bands */}
        <mesh geometry={UNIT_BOX} material={DOOR_MAT} position={[-1.65, 2.45, -1.6]} scale={[2.9, 4.9, 0.3]} castShadow />
        <mesh geometry={UNIT_BOX} material={DOOR_MAT} position={[1.65, 2.45, -1.6]} scale={[2.9, 4.9, 0.3]} castShadow />
        {[-1.65, 1.65].map((x) => (
          <mesh key={x} geometry={UNIT_BOX} material={IRON_MAT} position={[x, 2.6, -1.42]} scale={[2.6, 0.26, 0.06]} />
        ))}
        {[-1.65, 1.65].map((x) => (
          <mesh key={x} geometry={UNIT_BOX} material={IRON_MAT} position={[x, 3.9, -1.42]} scale={[2.6, 0.26, 0.06]} />
        ))}

        {/* torches flanking the gate */}
        {[-5.4, 5.4].map((x) => (
          <group key={x} position={[x, 6.4, 2.5]}>
            <mesh geometry={UNIT_BOX} material={IRON_MAT} position={[0, -0.7, 0]} scale={[0.22, 1.5, 0.22]} />
            <mesh geometry={UNIT_BOX} material={LANTERN_MAT} scale={[0.8, 1.2, 0.8]} castShadow />
          </group>
        ))}
      </group>

      {/* twin gate towers */}
      {[-15.5, 15.5].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh geometry={UNIT_BOX} material={WALL_STONE} position={[0, 10.1, 0]} scale={[7.6, 17, 7.6]} castShadow receiveShadow />
          <mesh geometry={UNIT_BOX} material={WALL_DARK} position={[0, 18.8, 0]} scale={[8.4, 0.7, 8.4]} castShadow />
          <Crenellations width={8} depth={8} y={20} scale={0.9} />
          <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[0, 12.5, 3.85]} scale={[1.5, 2.8, 0.2]} />
          <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[0, 8.5, 3.85]} scale={[1.2, 2.2, 0.2]} />
          <mesh geometry={UNIT_BOX} material={DOOR_MAT} position={[0, 5.6, 3.85]} scale={[2.4, 4.2, 0.22]} />
          <Banner y={19.6} color={roofMat} />
        </group>
      ))}

      {/* wing walls angling out from the towers */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 26, 0, side * 2.5]} rotation-y={side * 0.38}>
          <mesh geometry={UNIT_BOX} material={WALL_STONE} position={[side * 5.5, 3.4, 0]} scale={[13, 6.8, 2.2]} castShadow receiveShadow />
          <mesh geometry={UNIT_BOX} material={WALL_DARK} position={[side * 5.5, 6.9, 0]} scale={[13.6, 0.5, 2.8]} castShadow />
          <Crenellations width={12.5} depth={2.2} y={7.9} scale={0.7} />
        </group>
      ))}

      {/* garrison barracks on stone pads */}
      {barracks.map((b, i) => (
        <group key={i}>
          <mesh geometry={UNIT_BOX} material={PLINTH_MAT} position={[b.x, 3.4, b.z]} scale={[b.pad, 3.6, b.pad * 0.8]} castShadow receiveShadow />
          <House spec={{ x: b.x, z: b.z, w: b.w, h: b.h, d: b.d, rot: i === 0 ? 0.12 : -0.1, tone: i === 0 ? 0.2 : 0.5, chimney: i === 0, awning: false }} roofMat={roofMat} />
        </group>
      ))}

      {/* watch brazier */}
      <group position={[0, 0, -15]}>
        <mesh material={IRON_MAT} position={[0, 1.1, 0]} castShadow>
          <cylinderGeometry args={[2.2, 1.4, 2.2, 8]} />
        </mesh>
        <mesh geometry={UNIT_BOX} material={LANTERN_MAT} position={[0, 2.6, 0]} scale={[1.9, 0.9, 1.9]} />
      </group>
    </group>
  )
}

/** Low-poly ring wall with crenellations and corner towers. */
function WallRing({ kind, roofMat }: { kind: City['kind']; roofMat: THREE.Material }) {
  const isCity = kind === 'city'
  const radius = isCity ? 27 : 25
  const height = isCity ? 7.4 : 5
  const towers = useMemo(() => {
    const rnd = mulberry32(0xbeef + (isCity ? 11 : 3))
    const count = isCity ? 5 : 4
    const offset = rnd() * Math.PI
    return Array.from({ length: count }, (_, i) => {
      const angle = offset + (i / count) * Math.PI * 2
      return { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius, rot: -angle }
    })
  }, [isCity, radius])
  const merlons = useMemo(() => {
    const count = isCity ? 22 : 16
    return Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2
      return { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius, rot: -angle }
    })
  }, [isCity, radius])

  return (
    <group position={[0, 5.4, 0]}>
      <mesh position={[0, height / 2, 0]} material={isCity ? WALL_STONE : WOOD_MAT} castShadow receiveShadow>
        <cylinderGeometry args={[radius, radius + 0.8, height, isCity ? 14 : 10, 1, true]} />
      </mesh>
      <mesh position={[0, height + 0.15, 0]} material={WALL_DARK} castShadow>
        <cylinderGeometry args={[radius + 0.4, radius + 0.4, isCity ? 0.8 : 0.45, isCity ? 14 : 10, 1, true]} />
      </mesh>
      {merlons.map((m, i) => (
        <mesh
          key={i}
          geometry={UNIT_BOX}
          material={isCity ? WALL_DARK : WOOD_MAT}
          position={[m.x, height + 0.9, m.z]}
          rotation-y={m.rot}
          scale={[1.7, isCity ? 1.6 : 1.1, 1.1]}
          castShadow
        />
      ))}
      {towers.map((t, i) => (
        <group key={i} position={[t.x, 0, t.z]} rotation-y={t.rot}>
          <mesh material={isCity ? WALL_STONE : WOOD_MAT} position={[0, 4.6, 0]} castShadow>
            <cylinderGeometry args={[3.4, 3.9, 9.2, 6]} />
          </mesh>
          <mesh material={roofMat} position={[0, 11.4, 0]} castShadow>
            <coneGeometry args={[4.6, 5.2, 6]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
