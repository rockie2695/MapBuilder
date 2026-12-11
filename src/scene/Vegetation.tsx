import { useLayoutEffect, useMemo, useRef } from 'react'
import type { RefObject } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Area, Vec2 } from '../map/types'
import { areaHoleOutlines, areaOutline, polygonArea, scatterClustered } from '../map/geometry'
import { reliefHeight } from '../map/terrain'
import { SEASON_TINT } from '../map/season'
import { hashString, mulberry32 } from '../map/util'
import { useEditor } from '../store/editor'

const TRUNK_GEO = new THREE.CylinderGeometry(1.5, 2.2, 10, 5)
TRUNK_GEO.translate(0, 5, 0)

/** Conifer: two stacked cones so the crown reads as a fir, not a party hat. */
const CONIFER_GEO = (() => {
  const lower = new THREE.ConeGeometry(7.4, 15, 7)
  lower.translate(0, 15.5, 0)
  const upper = new THREE.ConeGeometry(5.1, 12.5, 7)
  upper.translate(0, 25, 0)
  const parts = [lower, upper]
  const merged = mergeGeometries(parts)
  if (merged) parts.forEach((p) => p.dispose())
  return merged ?? parts[0]
})()

/** Broadleaf: four flat-shaded blobs clumped into one crown. */
const BROADLEAF_GEO = (() => {
  const parts: THREE.BufferGeometry[] = []
  const blobs: [number, number, number, number][] = [
    [0, 19.5, 0, 8.4],
    [5.2, 16.2, 2.4, 6.1],
    [-4.6, 16.8, -2.6, 5.7],
    [0.6, 25, 0.5, 6.2],
  ]
  for (const [x, y, z, r] of blobs) {
    const geo = new THREE.IcosahedronGeometry(r, 0)
    geo.translate(x, y, z)
    parts.push(geo)
  }
  const merged = mergeGeometries(parts)
  if (merged) parts.forEach((p) => p.dispose())
  return merged ?? parts[0]
})()

/** Low shrub clump, no trunk. */
const SHRUB_GEO = (() => {
  const parts: THREE.BufferGeometry[] = []
  const blobs: [number, number, number, number][] = [
    [0, 4.4, 0, 4.9],
    [3.6, 3.5, 1.2, 3.4],
    [-3.2, 3.7, -1.4, 3.7],
  ]
  for (const [x, y, z, r] of blobs) {
    const geo = new THREE.IcosahedronGeometry(r, 0)
    geo.translate(x, y, z)
    parts.push(geo)
  }
  const merged = mergeGeometries(parts)
  if (merged) parts.forEach((p) => p.dispose())
  return merged ?? parts[0]
})()

/** Irregular low-poly rock body for mountains (radial noise, flat base). */
function makeRock(radius: number, height: number, sides: number, salt: number): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(radius, height, sides, 3)
  geo.translate(0, height / 2, 0)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const n = Math.sin(x * 12.9898 + z * 78.233 + salt) * 43758.5453
    const frac = n - Math.floor(n)
    const radial = 0.68 + frac * 0.62
    pos.setXYZ(i, x * radial, pos.getY(i), z * radial)
  }
  geo.computeVertexNormals()
  return geo
}

const ROCK_GEO = makeRock(30, 76, 6, 0)
const ROCK_GEO_B = makeRock(34, 66, 7, 1.7)

/** Snow cap with a deliberately broken rim so it is not a perfect cone. */
const SNOW_GEO = (() => {
  const geo = new THREE.ConeGeometry(14.2, 26, 7, 2)
  geo.translate(0, 62, 0)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    if (Math.hypot(x, z) < 0.5) continue
    const n = Math.sin(x * 4.7 + z * 9.1) * 311.7
    const frac = n - Math.floor(n)
    const radial = 0.82 + frac * 0.34
    pos.setXYZ(i, x * radial, pos.getY(i) - frac * 2.2, z * radial)
  }
  geo.computeVertexNormals()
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

/**
 * Grass tuft alpha sheet (black background, soft white blades). alphaMap reads
 * the green channel, so painting blades on black gives feathered edges.
 */
const GRASS_ALPHA = (() => {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#000000'
  ctx.fillRect(0, 0, size, size)
  const rnd = mulberry32(0x9e11)
  ctx.lineCap = 'round'
  for (let i = 0; i < 26; i++) {
    const baseX = 8 + rnd() * (size - 16)
    const height = 46 + rnd() * 74
    const lean = (rnd() - 0.5) * 34
    ctx.strokeStyle = `rgba(255,255,255,${0.55 + rnd() * 0.45})`
    ctx.lineWidth = 1.6 + rnd() * 2.8
    ctx.beginPath()
    ctx.moveTo(baseX, size - 2)
    ctx.quadraticCurveTo(baseX + lean * 0.35, size - height * 0.55, baseX + lean, size - height)
    ctx.stroke()
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.anisotropy = 4
  return tex
})()

/** Three crossed quads: a cheap, dense grass clump from any camera angle. */
const GRASS_GEO = (() => {
  const plane = new THREE.PlaneGeometry(26, 22)
  plane.translate(0, 11, 0)
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 3; i++) {
    const board = plane.clone()
    board.rotateY((i / 3) * Math.PI)
    parts.push(board)
  }
  const merged = mergeGeometries(parts)
  plane.dispose()
  if (merged) parts.forEach((p) => p.dispose())
  return merged ?? parts[0]
})()

const TRUNK_MAT = new THREE.MeshStandardMaterial({ color: '#4a3524', roughness: 1 })
const FOLIAGE_MAT = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 })
const ROCK_MAT = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.98, flatShading: true })
const SNOW_MAT = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, flatShading: true })
const GRASS_MAT = new THREE.MeshStandardMaterial({
  color: '#ffffff',
  roughness: 0.95,
  alphaMap: GRASS_ALPHA,
  alphaTest: 0.38,
  side: THREE.DoubleSide,
  flatShading: true,
})

interface InstanceItem {
  x: number
  z: number
  scale: number
  sx?: number
  sy?: number
  rot: number
}

interface TreeItem extends InstanceItem {
  hue: number
}

interface ForestTree extends TreeItem {
  /** 0 conifer, 1 broadleaf, 2 shrub. */
  kind: number
}

function useInstanceTransform<T extends InstanceItem>(
  ref: RefObject<THREE.InstancedMesh | null>,
  items: T[],
  renderOrder = 0,
) {
  const world = useEditor((s) => s.doc.world)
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
      pos.set(item.x, reliefHeight(item.x, item.z, world), item.z)
      scl.set(item.sx ?? item.scale, item.sy ?? item.scale, item.sx ?? item.scale)
      matrix.compose(pos, quat, scl)
      mesh.setMatrixAt(i, matrix)
    }
    mesh.count = items.length
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
    mesh.renderOrder = renderOrder
  }, [ref, items, renderOrder, world])
}

function useInstanceColors<T extends InstanceItem>(
  ref: RefObject<THREE.InstancedMesh | null>,
  items: T[],
  tint: (item: T, i: number) => THREE.Color,
) {
  const season = useEditor((s) => s.season)
  const st = SEASON_TINT[season]
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const color = new THREE.Color()
    for (let i = 0; i < items.length; i++) {
      mesh.setColorAt(i, color.copy(tint(items[i], i)).offsetHSL(st.hue, st.sat - 1, st.light))
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [ref, items, tint, season, st])
}

function forestCount(footprint: number, density: number): number {
  return Math.min(1600, Math.max(8, Math.round((footprint / 1500) * density)))
}

function mountainCount(footprint: number, density: number): number {
  return Math.min(420, Math.max(4, Math.round((footprint / 2600) * density)))
}

function grassCount(footprint: number, density: number): number {
  return Math.min(2800, Math.max(24, Math.round((footprint / 420) * density)))
}

/** Shared crown tints: conifers darker, broadleaf warmer, shrubs lighter. */
const coniferTint = (item: TreeItem) => {
  const color = new THREE.Color()
  return color.setHSL(0.31 + (item.hue - 0.5) * 0.05, 0.34, 0.15 + item.hue * 0.09)
}
const broadleafTint = (item: TreeItem) => {
  const color = new THREE.Color()
  return color.setHSL(0.265 + (item.hue - 0.5) * 0.07, 0.4, 0.19 + item.hue * 0.12)
}
const shrubTint = (item: TreeItem) => {
  const color = new THREE.Color()
  return color.setHSL(0.245 + (item.hue - 0.5) * 0.08, 0.36, 0.22 + item.hue * 0.12)
}

/** One instanced tree batch: trunk + crown (crown tinted per instance). */
function TreeBatch({
  items,
  crown,
  tint,
  trunk = true,
}: {
  items: TreeItem[]
  crown: THREE.BufferGeometry
  tint: (item: TreeItem, i: number) => THREE.Color
  trunk?: boolean
}) {
  const trunkRef = useRef<THREE.InstancedMesh>(null)
  const leafRef = useRef<THREE.InstancedMesh>(null)
  useInstanceTransform(trunkRef, trunk ? items : [])
  useInstanceTransform(leafRef, items)
  useInstanceColors(leafRef, items, tint)
  if (!items.length) return null
  return (
    <>
      {trunk && (
        <instancedMesh
          ref={trunkRef}
          args={[TRUNK_GEO, TRUNK_MAT, items.length]}
          castShadow
          receiveShadow
          frustumCulled={false}
        />
      )}
      <instancedMesh
        ref={leafRef}
        args={[crown, FOLIAGE_MAT, items.length]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
    </>
  )
}

export function Forest({ area }: { area: Area }) {
  const polyKey = JSON.stringify(area.polygon)
  const holesKey = JSON.stringify(area.holes)
  const { density, id } = area

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const outline = useMemo(() => areaOutline(area), [polyKey, area.rounded])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const holes = useMemo(() => areaHoleOutlines(area), [holesKey, area.rounded])
  const footprint = polygonArea(outline)

  const trees = useMemo<ForestTree[]>(() => {
    const count = forestCount(footprint, density)
    // Clustered placement plus a thin rim keeps the canopy from ending in a
    // hard scalloped edge.
    const points = scatterClustered(outline, holes, count, hashString(id), 34)
    const rnd = mulberry32(hashString(id) ^ 0x51ed)
    return points.map((p) => {
      const kind = rnd()
      const scale = 0.68 + rnd() * 0.76
      return {
        x: p.x,
        z: p.z,
        scale,
        sx: scale * (0.88 + rnd() * 0.34),
        sy: scale * (0.92 + rnd() * 0.36),
        rot: rnd() * Math.PI * 2,
        hue: rnd(),
        kind: kind < 0.6 ? 0 : kind < 0.9 ? 1 : 2,
      }
    })
  }, [outline, holes, footprint, density, id])

  const { conifers, broadleaf, shrubs } = useMemo(() => {
    const conifers: TreeItem[] = []
    const broadleaf: TreeItem[] = []
    const shrubs: TreeItem[] = []
    for (const tree of trees) {
      if (tree.kind === 0) conifers.push(tree)
      else if (tree.kind === 1) broadleaf.push(tree)
      else shrubs.push(tree)
    }
    return { conifers, broadleaf, shrubs }
  }, [trees])

  if (!trees.length) return null

  return (
    <group>
      <TreeBatch items={conifers} crown={CONIFER_GEO} tint={coniferTint} />
      <TreeBatch items={broadleaf} crown={BROADLEAF_GEO} tint={broadleafTint} />
      <TreeBatch items={shrubs} crown={SHRUB_GEO} tint={shrubTint} trunk={false} />
    </group>
  )
}

interface Peak extends InstanceItem {
  hue: number
}

function mountainTrees(
  outline: Vec2[],
  holes: Vec2[][],
  footprint: number,
  density: number,
  id: string,
): TreeItem[] {
  const count = Math.min(620, Math.max(4, Math.round(forestCount(footprint, density) * 0.42)))
  const points = scatterClustered(outline, holes, count, hashString(id) ^ 0x51ed, 26)
  const rnd = mulberry32(hashString(id) ^ 0x71c3)
  return points.map((p) => {
    const scale = 0.5 + rnd() * 0.5
    return {
      x: p.x,
      z: p.z,
      scale,
      sx: scale * (0.9 + rnd() * 0.3),
      sy: scale * (0.9 + rnd() * 0.4),
      rot: rnd() * Math.PI * 2,
      hue: rnd(),
    }
  })
}

function mountainTufts(
  outline: Vec2[],
  holes: Vec2[][],
  footprint: number,
  density: number,
  id: string,
): TreeItem[] {
  const count = Math.min(1600, Math.max(8, Math.round(grassCount(footprint, density) * 0.4)))
  const points = scatterClustered(outline, holes, count, hashString(id) ^ 0x3dd7, 20)
  const rnd = mulberry32(hashString(id) ^ 0x6c11)
  return points.map((p) => {
    const scale = 0.45 + rnd() * 0.6
    return {
      x: p.x,
      z: p.z,
      scale,
      sx: scale * (0.8 + rnd() * 0.4),
      sy: scale * (0.8 + rnd() * 0.5),
      rot: rnd() * Math.PI * 2,
      hue: rnd(),
    }
  })
}

export function Mountain({ area }: { area: Area }) {
  const polyKey = JSON.stringify(area.polygon)
  const holesKey = JSON.stringify(area.holes)
  const variant = area.variant ?? 'snow'
  const { density, id } = area

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const outline = useMemo(() => areaOutline(area), [polyKey, area.rounded])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const holes = useMemo(() => areaHoleOutlines(area), [holesKey, area.rounded])
  const footprint = polygonArea(outline)

  const peaks = useMemo<Peak[]>(() => {
    const count = mountainCount(footprint, density)
    const points = scatterClustered(outline, holes, count, hashString(id) ^ 0x2f1b, 30)
    const rnd = mulberry32(hashString(id) ^ 0x7a3d)
    return points.map((p) => {
      const scale = 0.55 + rnd() * 1.05
      const isGrass = variant === 'grass'
      const isBarren = variant === 'barren'
      return {
        x: p.x,
        z: p.z,
        scale,
        sx: scale * (0.78 + rnd() * 0.5) * (isBarren ? 1.08 : 1),
        sy: scale * (0.8 + rnd() * 0.55) * (isGrass ? 0.72 : 1) * (isBarren ? 1.12 : 1),
        rot: rnd() * Math.PI * 2,
        hue: rnd(),
      }
    })
  }, [outline, holes, footprint, density, id, variant])

  const peaksA = useMemo(() => peaks.filter((_, i) => i % 2 === 0), [peaks])
  const peaksB = useMemo(() => peaks.filter((_, i) => i % 2 === 1), [peaks])

  const foothills = useMemo<Peak[]>(() => {
    const rnd = mulberry32(hashString(id) ^ 0x9c21)
    return peaks.flatMap((peak) => {
      const n = 1 + Math.floor(rnd() * 2) + (variant === 'barren' ? 1 : 0)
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
  }, [peaks, variant, id])

  const trees = useMemo(
    () =>
      variant === 'forest' ? mountainTrees(outline, holes, footprint, density, id) : [],
    [variant, outline, holes, footprint, density, id],
  )

  const tufts = useMemo(
    () => (variant === 'grass' ? mountainTufts(outline, holes, footprint, density, id) : []),
    [variant, outline, holes, footprint, density, id],
  )

  const rockARef = useRef<THREE.InstancedMesh>(null)
  const rockBRef = useRef<THREE.InstancedMesh>(null)
  const capARef = useRef<THREE.InstancedMesh>(null)
  const capBRef = useRef<THREE.InstancedMesh>(null)
  const footRef = useRef<THREE.InstancedMesh>(null)
  const treeTrunkRef = useRef<THREE.InstancedMesh>(null)
  const treeLeafRef = useRef<THREE.InstancedMesh>(null)
  const grassRef = useRef<THREE.InstancedMesh>(null)

  useInstanceTransform(rockARef, peaksA)
  useInstanceTransform(rockBRef, peaksB)
  useInstanceTransform(capARef, peaksA)
  useInstanceTransform(capBRef, peaksB)
  useInstanceTransform(footRef, foothills)
  useInstanceTransform(treeTrunkRef, trees)
  useInstanceTransform(treeLeafRef, trees)
  useInstanceTransform(grassRef, tufts)

  const rockTint = useMemo(() => {
    const color = new THREE.Color()
    return (item: Peak) => {
      if (variant === 'forest') return color.setHSL(0.27, 0.2, 0.22 + item.hue * 0.12)
      if (variant === 'grass') return color.setHSL(0.21, 0.22, 0.28 + item.hue * 0.14)
      if (variant === 'barren') return color.setHSL(0.07, 0.27, 0.26 + item.hue * 0.15)
      return color.setHSL(0.08, 0.14, 0.3 + item.hue * 0.16)
    }
  }, [variant])

  const capTint = useMemo(() => {
    const color = new THREE.Color()
    return (item: Peak) => {
      if (variant === 'forest') return color.setHSL(0.29, 0.32, 0.2 + item.hue * 0.09)
      if (variant === 'grass') return color.setHSL(0.22, 0.38, 0.4 + item.hue * 0.12)
      return color.setHSL(0.1, 0.06, 0.86 + item.hue * 0.1)
    }
  }, [variant])

  const footTint = useMemo(() => {
    const color = new THREE.Color()
    return (item: Peak) => {
      if (variant === 'forest') return color.setHSL(0.26, 0.2, 0.18 + item.hue * 0.1)
      if (variant === 'grass') return color.setHSL(0.2, 0.24, 0.24 + item.hue * 0.12)
      if (variant === 'barren') return color.setHSL(0.06, 0.3, 0.22 + item.hue * 0.12)
      return color.setHSL(0.09, 0.12, 0.26 + item.hue * 0.14)
    }
  }, [variant])

  const tuftTint = useMemo(() => {
    const color = new THREE.Color()
    return (item: TreeItem) =>
      color.setHSL(0.22 + item.hue * 0.08, 0.34 + item.hue * 0.12, 0.3 + item.hue * 0.16)
  }, [])

  useInstanceColors(rockARef, peaksA, rockTint)
  useInstanceColors(rockBRef, peaksB, rockTint)
  useInstanceColors(capARef, peaksA, capTint)
  useInstanceColors(capBRef, peaksB, capTint)
  useInstanceColors(footRef, foothills, footTint)
  useInstanceColors(treeLeafRef, trees, broadleafTint)
  useInstanceColors(grassRef, tufts, tuftTint)

  if (!peaks.length) return null

  return (
    <group>
      <instancedMesh
        ref={rockARef}
        args={[ROCK_GEO, ROCK_MAT, Math.max(1, peaksA.length)]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={rockBRef}
        args={[ROCK_GEO_B, ROCK_MAT, Math.max(1, peaksB.length)]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
      {variant !== 'barren' && (
        <>
          <instancedMesh
            ref={capARef}
            args={[SNOW_GEO, SNOW_MAT, Math.max(1, peaksA.length)]}
            castShadow
            frustumCulled={false}
          />
          <instancedMesh
            ref={capBRef}
            args={[SNOW_GEO, SNOW_MAT, Math.max(1, peaksB.length)]}
            castShadow
            frustumCulled={false}
          />
        </>
      )}
      <instancedMesh
        ref={footRef}
        args={[FOOT_GEO, ROCK_MAT, Math.max(1, foothills.length)]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
      {trees.length > 0 && (
        <>
          <instancedMesh
            ref={treeTrunkRef}
            args={[TRUNK_GEO, TRUNK_MAT, trees.length]}
            castShadow
            receiveShadow
            frustumCulled={false}
          />
          <instancedMesh
            ref={treeLeafRef}
            args={[BROADLEAF_GEO, FOLIAGE_MAT, trees.length]}
            castShadow
            receiveShadow
            frustumCulled={false}
          />
        </>
      )}
      {tufts.length > 0 && (
        <instancedMesh
          ref={grassRef}
          args={[GRASS_GEO, GRASS_MAT, tufts.length]}
          receiveShadow
          frustumCulled={false}
        />
      )}
    </group>
  )
}

export function Grass({ area }: { area: Area }) {
  const polyKey = JSON.stringify(area.polygon)
  const holesKey = JSON.stringify(area.holes)
  const { density, id } = area

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const outline = useMemo(() => areaOutline(area), [polyKey, area.rounded])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const holes = useMemo(() => areaHoleOutlines(area), [holesKey, area.rounded])
  const footprint = polygonArea(outline)

  const tufts = useMemo<TreeItem[]>(() => {
    const count = grassCount(footprint, density)
    const points = scatterClustered(outline, holes, count, hashString(id) ^ 0x3dd7, 18)
    const rnd = mulberry32(hashString(id) ^ 0x6c11)
    return points.map((p) => {
      const scale = 0.55 + rnd() * 0.85
      return {
        x: p.x,
        z: p.z,
        scale,
        sx: scale * (0.82 + rnd() * 0.4),
        sy: scale * (0.8 + rnd() * 0.5),
        rot: rnd() * Math.PI * 2,
        hue: rnd(),
      }
    })
  }, [outline, holes, footprint, density, id])

  const ref = useRef<THREE.InstancedMesh>(null)
  useInstanceTransform(ref, tufts)

  const tint = useMemo(() => {
    const color = new THREE.Color()
    return (item: TreeItem) =>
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
