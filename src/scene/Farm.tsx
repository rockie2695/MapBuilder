import { useLayoutEffect, useMemo, useRef } from 'react'
import type { RefObject } from 'react'
import * as THREE from 'three'
import type { Area } from '../map/types'
import { areaHoleOutlines, areaOutline, pointInArea } from '../map/geometry'
import { reliefHeight } from '../map/terrain'
import { hashString, mulberry32 } from '../map/util'
import { useEditor } from '../store/editor'

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1)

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

const PLOT_MAT = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.96 })
const FURROW_MAT = new THREE.MeshStandardMaterial({ color: '#6b5232', roughness: 1 })
const YARD_MAT = new THREE.MeshStandardMaterial({ color: '#8a6a46', roughness: 1 })
const STONE_MAT = new THREE.MeshStandardMaterial({ color: '#9a8464', roughness: 0.94, flatShading: true })
const WALL_MAT = new THREE.MeshStandardMaterial({ color: '#ddcba6', roughness: 0.9 })
const WALL_ALT = new THREE.MeshStandardMaterial({ color: '#cbb58d', roughness: 0.9 })
const BARN_MAT = new THREE.MeshStandardMaterial({ color: '#a86a45', roughness: 0.92 })
const ROOF_MAT = new THREE.MeshStandardMaterial({ color: '#7d412d', roughness: 0.88, flatShading: true })
const BARN_ROOF_MAT = new THREE.MeshStandardMaterial({ color: '#5f3828', roughness: 0.9, flatShading: true })
const WOOD_MAT = new THREE.MeshStandardMaterial({ color: '#6b5138', roughness: 0.96, flatShading: true })
const DARK_WOOD_MAT = new THREE.MeshStandardMaterial({ color: '#4a3423', roughness: 0.96 })
const WINDOW_MAT = new THREE.MeshStandardMaterial({ color: '#3a2b1d', roughness: 0.8 })
const SILO_MAT = new THREE.MeshStandardMaterial({ color: '#c2bcae', roughness: 0.88 })
const SILO_BAND_MAT = new THREE.MeshStandardMaterial({ color: '#8d8678', roughness: 0.7, metalness: 0.2 })
const HAY_MAT = new THREE.MeshStandardMaterial({ color: '#c9a24a', roughness: 1 })
const FENCE_MAT = new THREE.MeshStandardMaterial({ color: '#7a5c3b', roughness: 0.98 })

const PLOT_COLORS = ['#c9a24a', '#b5a64d', '#93a04b', '#a98348', '#d2b35c'].map(
  (color) => new THREE.Color(color),
)

interface Plot {
  x: number
  z: number
  w: number
  d: number
  rot: number
  tone: number
}

interface Furrow {
  x: number
  z: number
  w: number
  rot: number
}

interface Layout {
  plots: Plot[]
  furrows: Furrow[]
  farmsteads: Plot[]
}

function usePlotTransforms(
  ref: RefObject<THREE.InstancedMesh | null>,
  plots: Plot[],
  y: number,
) {
  const world = useEditor((s) => s.doc.world)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const matrix = new THREE.Matrix4()
    const quat = new THREE.Quaternion()
    const euler = new THREE.Euler()
    const pos = new THREE.Vector3()
    const scale = new THREE.Vector3()
    for (let i = 0; i < plots.length; i++) {
      const plot = plots[i]
      euler.set(0, plot.rot, 0)
      quat.setFromEuler(euler)
      pos.set(plot.x, y + reliefHeight(plot.x, plot.z, world), plot.z)
      scale.set(plot.w, 1.2, plot.d)
      matrix.compose(pos, quat, scale)
      mesh.setMatrixAt(i, matrix)
    }
    mesh.count = plots.length
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [ref, plots, y, world])
}

function useFurrowTransforms(
  ref: RefObject<THREE.InstancedMesh | null>,
  furrows: Furrow[],
) {
  const world = useEditor((s) => s.doc.world)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const matrix = new THREE.Matrix4()
    const quat = new THREE.Quaternion()
    const euler = new THREE.Euler()
    const pos = new THREE.Vector3()
    const scale = new THREE.Vector3()
    for (let i = 0; i < furrows.length; i++) {
      const furrow = furrows[i]
      euler.set(0, furrow.rot, 0)
      quat.setFromEuler(euler)
      pos.set(furrow.x, 1.72 + reliefHeight(furrow.x, furrow.z, world), furrow.z)
      scale.set(furrow.w, 0.36, 2.3)
      matrix.compose(pos, quat, scale)
      mesh.setMatrixAt(i, matrix)
    }
    mesh.count = furrows.length
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [ref, furrows, world])
}

function usePlotColors(
  ref: RefObject<THREE.InstancedMesh | null>,
  plots: Plot[],
) {
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    for (let i = 0; i < plots.length; i++) {
      mesh.setColorAt(i, PLOT_COLORS[plots[i].tone % PLOT_COLORS.length])
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [ref, plots])
}

export function Farm({ area }: { area: Area }) {
  const polyKey = JSON.stringify(area.polygon)
  const holesKey = JSON.stringify(area.holes)
  const { id, rounded } = area

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const outline = useMemo(() => areaOutline(area), [polyKey, rounded])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const holes = useMemo(() => areaHoleOutlines(area), [holesKey, rounded])

  const layout = useMemo<Layout>(() => {
    if (outline.length < 3) return { plots: [], furrows: [], farmsteads: [] }

    let minX = Infinity
    let maxX = -Infinity
    let minZ = Infinity
    let maxZ = -Infinity
    for (const p of outline) {
      if (p.x < minX) minX = p.x
      if (p.x > maxX) maxX = p.x
      if (p.z < minZ) minZ = p.z
      if (p.z > maxZ) maxZ = p.z
    }

    const rnd = mulberry32(hashString(id) ^ 0x51a7)
    const cell = 58
    const plots: Plot[] = []

    for (let x = minX + cell / 2; x <= maxX; x += cell) {
      for (let z = minZ + cell / 2; z <= maxZ; z += cell) {
        if (!pointInArea({ x, z }, outline, holes)) continue
        if (rnd() < 0.08) continue

        const w = cell * (0.74 + rnd() * 0.16)
        const d = cell * (0.74 + rnd() * 0.16)
        const rot = (rnd() - 0.5) * 0.08
        const inset = 0.42
        const inside = [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ].every(([sx, sz]) =>
          pointInArea(
            { x: x + sx * w * inset, z: z + sz * d * inset },
            outline,
            holes,
          ),
        )
        if (!inside) continue

        plots.push({ x, z, w, d, rot, tone: Math.floor(rnd() * PLOT_COLORS.length) })
      }
    }

    // Very large farm regions can produce thousands of cells; keep the field readable.
    const capped =
      plots.length > 320
        ? plots.filter((_, i) => i % Math.ceil(plots.length / 320) === 0)
        : plots

    const furrows: Furrow[] = []
    for (const plot of capped) {
      const cos = Math.cos(plot.rot)
      const sin = Math.sin(plot.rot)
      for (const k of [-0.3, 0, 0.3]) {
        const offset = plot.d * k
        furrows.push({
          x: plot.x + sin * offset,
          z: plot.z + cos * offset,
          w: plot.w * 0.9,
          rot: plot.rot,
        })
      }
    }

    const farmsteads: Plot[] = []
    for (let i = 1; i < capped.length && farmsteads.length < 4; i += 3 + Math.floor(rnd() * 3)) {
      const plot = capped[i]
      if (farmsteads.every((f) => Math.hypot(f.x - plot.x, f.z - plot.z) > 130)) {
        farmsteads.push(plot)
      }
    }

    return { plots: capped, furrows, farmsteads }
  }, [outline, holes, id])

  const plotRef = useRef<THREE.InstancedMesh>(null)
  const furrowRef = useRef<THREE.InstancedMesh>(null)

  usePlotTransforms(plotRef, layout.plots, 1.1)
  useFurrowTransforms(furrowRef, layout.furrows)
  usePlotColors(plotRef, layout.plots)

  if (!layout.plots.length) return null

  return (
    <group>
      <instancedMesh
        ref={plotRef}
        args={[UNIT_BOX, PLOT_MAT, layout.plots.length]}
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={furrowRef}
        args={[UNIT_BOX, FURROW_MAT, layout.furrows.length]}
        receiveShadow
        frustumCulled={false}
      />
      {layout.farmsteads.map((plot, i) => (
        <Farmstead key={i} plot={plot} />
      ))}
    </group>
  )
}

function Farmstead({ plot }: { plot: Plot }) {
  const world = useEditor((s) => s.doc.world)
  const posts = useMemo(() => {
    const out: { x: number; z: number }[] = []
    const count = 8
    for (let i = 0; i < count; i++) {
      const x = -plot.w * 0.45 + (i / (count - 1)) * plot.w * 0.9
      out.push({ x, z: -plot.d * 0.45 }, { x, z: plot.d * 0.45 })
    }
    return out
  }, [plot.w, plot.d])

  const wall = plot.tone % 2 === 0 ? WALL_MAT : WALL_ALT

  return (
    <group position={[plot.x, 1.7 + reliefHeight(plot.x, plot.z, world), plot.z]} rotation-y={plot.rot}>
      <mesh geometry={UNIT_BOX} material={YARD_MAT} position={[0, 0.1, 0]} scale={[plot.w * 0.92, 0.3, plot.d * 0.92]} receiveShadow />

      {/* Farmhouse */}
      <group position={[-plot.w * 0.17, 0, -plot.d * 0.1]}>
        <mesh geometry={UNIT_BOX} material={STONE_MAT} position={[0, 0.55, 0]} scale={[12, 1.1, 10]} castShadow receiveShadow />
        <mesh geometry={UNIT_BOX} material={wall} position={[0, 4.2, 0]} scale={[11, 6.4, 9]} castShadow receiveShadow />
        <mesh geometry={GABLE_GEO} material={ROOF_MAT} position={[0, 7.4, 0]} scale={[12.8, 4, 10.2]} castShadow />
        <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[0, 11.3, 0]} scale={[0.5, 0.4, 10.5]} castShadow />
        <mesh geometry={UNIT_BOX} material={STONE_MAT} position={[3.7, 10, -1.2]} scale={[1.4, 3.8, 1.4]} castShadow />
        <mesh geometry={UNIT_BOX} material={DARK_WOOD_MAT} position={[3.7, 12, -1.2]} scale={[1.8, 0.35, 1.8]} castShadow />
        <mesh geometry={UNIT_BOX} material={DARK_WOOD_MAT} position={[0, 2.7, 4.54]} scale={[3, 4.2, 0.2]} />
        <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[-3.3, 5.3, 4.54]} scale={[2, 2.4, 0.2]} />
        <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[3.3, 5.3, 4.54]} scale={[2, 2.4, 0.2]} />
        <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[-3.3, 5.3, -4.54]} scale={[2, 2.4, 0.2]} />
        <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[-4.4, 4.2, 4.56]} scale={[0.42, 6.2, 0.16]} />
        <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[4.4, 4.2, 4.56]} scale={[0.42, 6.2, 0.16]} />
        <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[0, 6.6, 4.56]} scale={[11, 0.38, 0.16]} />
        <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[0, 8.8, 4.3]} scale={[1.8, 1.7, 0.2]} />
      </group>

      {/* Barn */}
      <group position={[plot.w * 0.22, 0, plot.d * 0.12]}>
        <mesh geometry={UNIT_BOX} material={STONE_MAT} position={[0, 0.5, 0]} scale={[14, 1, 12]} castShadow receiveShadow />
        <mesh geometry={UNIT_BOX} material={BARN_MAT} position={[0, 4.4, 0]} scale={[13, 6.8, 11]} castShadow receiveShadow />
        <mesh geometry={GABLE_GEO} material={BARN_ROOF_MAT} position={[0, 7.8, 0]} scale={[14.6, 4.4, 12.3]} castShadow />
        <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[0, 11.9, 0]} scale={[0.55, 0.45, 12.4]} castShadow />
        <mesh geometry={UNIT_BOX} material={DARK_WOOD_MAT} position={[0, 3.6, 5.54]} scale={[5.2, 5.6, 0.22]} />
        <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[0, 6.8, 5.56]} scale={[5.6, 0.5, 0.24]} />
        <mesh geometry={UNIT_BOX} material={WINDOW_MAT} position={[0, 7.6, 5.42]} scale={[2.2, 1.8, 0.2]} />
        <mesh geometry={UNIT_BOX} material={WOOD_MAT} position={[0, 4.6, -5.54]} scale={[4, 4.4, 0.2]} />
      </group>

      {/* Silo */}
      <group position={[plot.w * 0.33, 0, -plot.d * 0.27]}>
        <mesh material={SILO_MAT} position={[0, 6.6, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[3, 3.25, 13, 10]} />
        </mesh>
        {[2.2, 6.2, 10.2].map((y) => (
          <mesh key={y} material={SILO_BAND_MAT} position={[0, y, 0]}>
            <cylinderGeometry args={[3.12, 3.12, 0.3, 10]} />
          </mesh>
        ))}
        <mesh material={SILO_BAND_MAT} position={[0, 13.6, 0]} castShadow>
          <coneGeometry args={[3.5, 2.8, 10]} />
        </mesh>
        <mesh geometry={UNIT_BOX} material={SILO_BAND_MAT} position={[0, 15.3, 0]} scale={[0.28, 1.4, 0.28]} />
      </group>

      {/* Haystacks */}
      <group position={[-plot.w * 0.33, 0, plot.d * 0.27]}>
        <mesh material={HAY_MAT} position={[0, 2.2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[3.3, 3.6, 4.4, 9]} />
        </mesh>
        <mesh material={HAY_MAT} position={[0, 5.7, 0]} castShadow>
          <coneGeometry args={[3.8, 3.6, 9]} />
        </mesh>
      </group>

      {/* Fence */}
      {posts.map((post, i) => (
        <mesh key={i} geometry={UNIT_BOX} material={FENCE_MAT} position={[post.x, 1.4, post.z]} scale={[0.55, 2.8, 0.55]} castShadow />
      ))}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh geometry={UNIT_BOX} material={FENCE_MAT} position={[0, 1.1, side * plot.d * 0.45]} scale={[plot.w * 0.9, 0.32, 0.35]} castShadow />
          <mesh geometry={UNIT_BOX} material={FENCE_MAT} position={[0, 2.1, side * plot.d * 0.45]} scale={[plot.w * 0.9, 0.32, 0.35]} castShadow />
        </group>
      ))}
    </group>
  )
}
