import { useLayoutEffect, useMemo, useRef } from 'react'
import type { RefObject } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Area, Vec2 } from '../map/types'
import { polygonArea, scatterPoints } from '../map/geometry'
import { hashString, mulberry32 } from '../map/util'

const TRUNK_GEO = new THREE.CylinderGeometry(1.5, 2.2, 10, 5)
TRUNK_GEO.translate(0, 5, 0)

const FOLIAGE_GEO = new THREE.ConeGeometry(6.6, 17, 6)
FOLIAGE_GEO.translate(0, 18.5, 0)

/** Irregular low-poly rock body for mountains (radial noise, flat base). */
const ROCK_GEO = (() => {
  const geo = new THREE.ConeGeometry(30, 76, 6, 3)
  geo.translate(0, 38, 0)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const n = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453
    const frac = n - Math.floor(n)
    const radial = 0.72 + frac * 0.56
    pos.setXYZ(i, x * radial, pos.getY(i), z * radial)
  }
  geo.computeVertexNormals()
  return geo
})()

/** Snow cap sitting on the rock body; shares each peak's transform. */
const SNOW_GEO = (() => {
  const geo = new THREE.ConeGeometry(13.5, 24, 6, 1)
  geo.translate(0, 64, 0)
  return geo
})()

/** Small foothill boulder. */
const FOOT_GEO = (() => {
  const geo = new THREE.ConeGeometry(11, 16, 5, 1)
  geo.translate(0, 8, 0)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const n = Math.sin(x * 7.31 + z * 23.7) * 917.53
    const frac = n - Math.floor(n)
    const radial = 0.7 + frac * 0.6
    pos.setXYZ(i, x * radial, pos.getY(i), z * radial)
  }
  geo.computeVertexNormals()
  return geo
})()

/** Grass tuft: five low-poly blades leaning outward from the center. */
const GRASS_GEO = (() => {
  const blades: THREE.BufferGeometry[] = []
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2
    const lean = 0.28 + (i % 2) * 0.14
    const blade = new THREE.ConeGeometry(1.7, 10 + (i % 3) * 2.6, 3)
    blade.translate(0, blade.parameters.height / 2, 0)
    blade.rotateZ(lean)
    blade.rotateY(angle)
    blades.push(blade)
  }
  const merged = mergeGeometries(blades)
  blades.forEach((b) => b.dispose())
  return merged ?? FOLIAGE_GEO
})()

const TRUNK_MAT = new THREE.MeshStandardMaterial({ color: '#4a3524', roughness: 1 })
const FOLIAGE_MAT = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 })
const ROCK_MAT = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.98, flatShading: true })
const SNOW_MAT = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, flatShading: true })
const GRASS_MAT = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true })

interface InstanceItem {
  x: number
  z: number
  scale: number
  sx?: number
  sy?: number
  rot: number
}

function useInstanceTransform<T extends InstanceItem>(
  ref: RefObject<THREE.InstancedMesh | null>,
  items: T[],
  renderOrder = 0,
) {
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const matrix = new THREE.Matrix4()
    const quat = new THREE.Quaternion()
    const euler = new THREE.Euler()
    const pos = new THREE.Vector3()
    const scl = new THREE.Vector3()
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      euler.set(0, item.rot, 0)
      quat.setFromEuler(euler)
      pos.set(item.x, 0, item.z)
      scl.set(item.sx ?? item.scale, item.sy ?? item.scale, item.sx ?? item.scale)
      matrix.compose(pos, quat, scl)
      mesh.setMatrixAt(i, matrix)
    }
    mesh.count = items.length
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
    mesh.renderOrder = renderOrder
  }, [ref, items, renderOrder])
}

function useInstanceColors<T extends InstanceItem>(
  ref: RefObject<THREE.InstancedMesh | null>,
  items: T[],
  tint: (item: T, i: number) => THREE.Color,
) {
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    for (let i = 0; i < items.length; i++) mesh.setColorAt(i, tint(items[i], i))
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [ref, items, tint])
}

function forestCount(area: Area): number {
  return Math.min(1600, Math.max(8, Math.round((polygonArea(area.polygon) / 1500) * area.density)))
}

function mountainCount(area: Area): number {
  return Math.min(420, Math.max(4, Math.round((polygonArea(area.polygon) / 2600) * area.density)))
}

function grassCount(area: Area): number {
  return Math.min(2800, Math.max(24, Math.round((polygonArea(area.polygon) / 420) * area.density)))
}

export function Forest({ area }: { area: Area }) {
  const polyKey = JSON.stringify(area.polygon)
  const holesKey = JSON.stringify(area.holes)

  const trees = useMemo(() => {
    const count = forestCount(area)
    const points: Vec2[] = scatterPoints(area.polygon, area.holes, count, hashString(area.id))
    const rnd = mulberry32(hashString(area.id) ^ 0x51ed)
    return points.map((p) => ({
      x: p.x,
      z: p.z,
      scale: 0.72 + rnd() * 0.72,
      rot: rnd() * Math.PI * 2,
      hue: rnd(),
    }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [polyKey, holesKey, area.density, area.id])

  const trunkRef = useRef<THREE.InstancedMesh>(null)
  const leafRef = useRef<THREE.InstancedMesh>(null)

  useInstanceTransform(trunkRef, trees)
  useInstanceTransform(leafRef, trees)

  const tint = useMemo(() => {
    const color = new THREE.Color()
    return (item: { hue: number }) => color.setHSL(0.3 + (item.hue - 0.5) * 0.07, 0.34, 0.16 + item.hue * 0.13)
  }, [])

  useInstanceColors(leafRef, trees, tint)

  if (!trees.length) return null

  return (
    <group>
      <instancedMesh
        ref={trunkRef}
        args={[TRUNK_GEO, TRUNK_MAT, trees.length]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={leafRef}
        args={[FOLIAGE_GEO, FOLIAGE_MAT, trees.length]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
    </group>
  )
}

interface Peak extends InstanceItem {
  hue: number
}

export function Mountain({ area }: { area: Area }) {
  const polyKey = JSON.stringify(area.polygon)
  const holesKey = JSON.stringify(area.holes)

  const peaks = useMemo<Peak[]>(() => {
    const count = mountainCount(area)
    const points = scatterPoints(area.polygon, area.holes, count, hashString(area.id) ^ 0x2f1b)
    const rnd = mulberry32(hashString(area.id) ^ 0x7a3d)
    return points.map((p) => {
      const scale = 0.55 + rnd() * 1.05
      return {
        x: p.x,
        z: p.z,
        scale,
        sx: scale * (0.78 + rnd() * 0.5),
        sy: scale * (0.8 + rnd() * 0.55),
        rot: rnd() * Math.PI * 2,
        hue: rnd(),
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [polyKey, holesKey, area.density, area.id])

  const foothills = useMemo<Peak[]>(() => {
    const rnd = mulberry32(hashString(area.id) ^ 0x9c21)
    return peaks.flatMap((peak) => {
      const n = 1 + Math.floor(rnd() * 2)
      return Array.from({ length: n }, () => {
        const angle = rnd() * Math.PI * 2
        const dist = 20 + rnd() * 26
        const scale = 0.32 + rnd() * 0.4
        return {
          x: peak.x + Math.cos(angle) * dist * peak.sx!,
          z: peak.z + Math.sin(angle) * dist * peak.sx!,
          scale,
          sx: scale * (0.8 + rnd() * 0.4),
          sy: scale * (0.7 + rnd() * 0.4),
          rot: rnd() * Math.PI * 2,
          hue: rnd(),
        }
      })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peaks])

  const rockRef = useRef<THREE.InstancedMesh>(null)
  const snowRef = useRef<THREE.InstancedMesh>(null)
  const footRef = useRef<THREE.InstancedMesh>(null)

  useInstanceTransform(rockRef, peaks)
  useInstanceTransform(snowRef, peaks)
  useInstanceTransform(footRef, foothills)

  const rockTint = useMemo(() => {
    const color = new THREE.Color()
    return (item: { hue: number }) => color.setHSL(0.08, 0.14, 0.3 + item.hue * 0.16)
  }, [])

  const snowTint = useMemo(() => {
    const color = new THREE.Color()
    return (item: { hue: number }) => color.setHSL(0.1, 0.06, 0.86 + item.hue * 0.1)
  }, [])

  const footTint = useMemo(() => {
    const color = new THREE.Color()
    return (item: { hue: number }) => color.setHSL(0.09, 0.12, 0.26 + item.hue * 0.14)
  }, [])

  useInstanceColors(rockRef, peaks, rockTint)
  useInstanceColors(snowRef, peaks, snowTint)
  useInstanceColors(footRef, foothills, footTint)

  if (!peaks.length) return null

  return (
    <group>
      <instancedMesh
        ref={rockRef}
        args={[ROCK_GEO, ROCK_MAT, peaks.length]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={snowRef}
        args={[SNOW_GEO, SNOW_MAT, peaks.length]}
        castShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={footRef}
        args={[FOOT_GEO, ROCK_MAT, foothills.length]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
    </group>
  )
}

interface Tuft extends InstanceItem {
  hue: number
}

export function Grass({ area }: { area: Area }) {
  const polyKey = JSON.stringify(area.polygon)
  const holesKey = JSON.stringify(area.holes)

  const tufts = useMemo<Tuft[]>(() => {
    const count = grassCount(area)
    const points: Vec2[] = scatterPoints(area.polygon, area.holes, count, hashString(area.id) ^ 0x3dd7)
    const rnd = mulberry32(hashString(area.id) ^ 0x6c11)
    return points.map((p) => ({
      x: p.x,
      z: p.z,
      scale: 0.6 + rnd() * 0.9,
      rot: rnd() * Math.PI * 2,
      hue: rnd(),
    }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [polyKey, holesKey, area.density, area.id])

  const ref = useRef<THREE.InstancedMesh>(null)
  useInstanceTransform(ref, tufts)

  const tint = useMemo(() => {
    const color = new THREE.Color()
    return (item: { hue: number }) =>
      color.setHSL(0.22 + item.hue * 0.09, 0.32 + item.hue * 0.14, 0.28 + item.hue * 0.17)
  }, [])

  useInstanceColors(ref, tufts, tint)

  if (!tufts.length) return null

  return (
    <instancedMesh
      ref={ref}
      args={[GRASS_GEO, GRASS_MAT, tufts.length]}
      receiveShadow
      frustumCulled={false}
    />
  )
}
