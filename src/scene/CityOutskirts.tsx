import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { City, MapDoc, Vec2 } from '../map/types'
import { areaHoleOutlines, areaOutline, buildPath, pointInArea } from '../map/geometry'
import { reliefHeight } from '../map/terrain'
import { SEASON_TINT } from '../map/season'
import { hashString, mulberry32 } from '../map/util'
import { useEditor } from '../store/editor'

/**
 * Farmland skirt around a detailed settlement: field plots, hedgerows and a
 * track leading out of the gate. Built as one merged vertex-coloured mesh plus
 * a draped path and a single instanced crown batch, so a detailed city costs
 * three extra draw calls instead of dozens.
 */

const PLOT_LIFT = 1.45
const HEDGE_LIFT = 3.4

/** Canvas furrow pattern, tiled per plot. Dark rows multiply the plot tint. */
const FURROW_TEX = (() => {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, size, size)
  const rnd = mulberry32(0x51f0)
  const rows = 7
  for (let i = 0; i < rows; i++) {
    const y = ((i + 0.5) / rows) * size
    ctx.fillStyle = `rgba(90,70,40,${0.24 + rnd() * 0.14})`
    ctx.fillRect(0, y, size, Math.max(2, size / rows / 2.6))
  }
  // ragged edge noise so the texture does not read as a printed grid
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = `rgba(120,100,60,${0.02 + rnd() * 0.05})`
    ctx.fillRect(rnd() * size, rnd() * size, 2 + rnd() * 7, 1 + rnd() * 3)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 4
  return tex
})()

const FIELD_MAT = new THREE.MeshStandardMaterial({
  map: FURROW_TEX,
  vertexColors: true,
  roughness: 0.96,
})
const PATH_MAT = new THREE.MeshStandardMaterial({ color: '#a98a5c', roughness: 1 })
const CROWN_GEO = new THREE.IcosahedronGeometry(6.4, 0)
const CROWN_MAT = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true })

interface Plot {
  cx: number
  cz: number
  w: number
  d: number
  rot: number
  color: THREE.Color
  hedges: boolean[]
}

function addQuad(
  positions: number[],
  colors: number[],
  uvs: number[],
  corners: [Vec2, Vec2, Vec2, Vec2],
  lift: number,
  color: THREE.Color,
  height: (x: number, z: number) => number,
  subdiv = 2,
) {
  for (let ix = 0; ix < subdiv; ix++) {
    for (let iz = 0; iz < subdiv; iz++) {
      const u0 = ix / subdiv
      const u1 = (ix + 1) / subdiv
      const v0 = iz / subdiv
      const v1 = (iz + 1) / subdiv
      const at = (u: number, v: number): Vec2 => {
        const top = {
          x: corners[0].x + (corners[1].x - corners[0].x) * u,
          z: corners[0].z + (corners[1].z - corners[0].z) * u,
        }
        const bottom = {
          x: corners[3].x + (corners[2].x - corners[3].x) * u,
          z: corners[3].z + (corners[2].z - corners[3].z) * u,
        }
        return { x: top.x + (bottom.x - top.x) * v, z: top.z + (bottom.z - top.z) * v }
      }
      const p00 = at(u0, v0)
      const p10 = at(u1, v0)
      const p11 = at(u1, v1)
      const p01 = at(u0, v1)
      const verts: [Vec2, number, number][] = [
        [p00, u0, v0],
        [p11, u1, v1],
        [p10, u1, v0],
        [p00, u0, v0],
        [p01, u0, v1],
        [p11, u1, v1],
      ]
      for (const [p, u, v] of verts) {
        positions.push(p.x, height(p.x, p.z) + lift, p.z)
        colors.push(color.r, color.g, color.b)
        uvs.push(u, v)
      }
    }
  }
}

const PLOT_PALETTE = ['#cdba7c', '#bfae6b', '#a9a563', '#c6ab6f', '#9f9c58', '#d0bc84']

export function CityOutskirts({ city, world }: { city: City; world: MapDoc['world'] }) {
  const season = useEditor((s) => s.season)
  const areas = useEditor((s) => s.doc.areas)
  const seed = useMemo(() => hashString(city.id) ^ 0x6f11, [city.id])
  const height = useMemo(() => (x: number, z: number) => reliefHeight(x, z, world), [world])
  const st = SEASON_TINT[season]

  /* Plots sit in a loose ring outside the walls, skipping water. */
  const plots = useMemo<Plot[]>(() => {
    const rnd = mulberry32(seed)
    const waters = areas
      .filter((a) => a.kind === 'water')
      .map((a) => ({ outline: areaOutline(a), holes: areaHoleOutlines(a) }))
    const out: Plot[] = []
    const count = 11 + Math.floor(rnd() * 6)
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (rnd() - 0.5) * 0.45
      const dist = 68 + rnd() * 74
      const cx = city.x + Math.cos(angle) * dist
      const cz = city.z + Math.sin(angle) * dist
      if (waters.some((w) => pointInArea({ x: cx, z: cz }, w.outline, w.holes))) continue
      const color = new THREE.Color(PLOT_PALETTE[Math.floor(rnd() * PLOT_PALETTE.length)])
      color.offsetHSL(st.hue, st.sat - 1, st.light)
      const hedges = Array.from({ length: 4 }, () => rnd() > 0.52)
      out.push({
        cx,
        cz,
        w: 13 + rnd() * 15,
        d: 10 + rnd() * 13,
        rot: angle + (rnd() - 0.5) * 0.5,
        color,
        hedges,
      })
    }
    return out
  }, [city.x, city.z, seed, areas, st])

  /* Merged plots + hedges: one mesh, per-plot tint, shared furrow texture. */
  const fieldGeo = useMemo(() => {
    const positions: number[] = []
    const colors: number[] = []
    const uvs: number[] = []
    const hedgeColor = new THREE.Color('#4a6b3c').offsetHSL(st.hue, st.sat - 1, st.light)
    for (const plot of plots) {
      const cos = Math.cos(plot.rot)
      const sin = Math.sin(plot.rot)
      const hw = plot.w / 2
      const hd = plot.d / 2
      const corner = (sx: number, sz: number): Vec2 => ({
        x: plot.cx + sx * hw * cos - sz * hd * sin,
        z: plot.cz + sx * hw * sin + sz * hd * cos,
      })
      const c00 = corner(-1, -1)
      const c10 = corner(1, -1)
      const c11 = corner(1, 1)
      const c01 = corner(-1, 1)
      addQuad(positions, colors, uvs, [c00, c10, c11, c01], PLOT_LIFT, plot.color, height)
      // Hedges: thin raised strips along selected edges.
      const edges: [Vec2, Vec2][] = [
        [c00, c10],
        [c10, c11],
        [c11, c01],
        [c01, c00],
      ]
      edges.forEach((edge, i) => {
        if (!plot.hedges[i]) return
        const dx = edge[1].x - edge[0].x
        const dz = edge[1].z - edge[0].z
        const len = Math.hypot(dx, dz) || 1
        const nx = (-dz / len) * 1.4
        const nz = (dx / len) * 1.4
        addQuad(
          positions,
          colors,
          uvs,
          [
            { x: edge[0].x - nx, z: edge[0].z - nz },
            { x: edge[1].x - nx, z: edge[1].z - nz },
            { x: edge[1].x + nx, z: edge[1].z + nz },
            { x: edge[0].x + nx, z: edge[0].z + nz },
          ],
          HEDGE_LIFT,
          hedgeColor,
          height,
          3,
        )
      })
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geo.computeVertexNormals()
    return geo
  }, [plots, height, st])

  useEffect(() => () => fieldGeo.dispose(), [fieldGeo])

  /* A track from the gate out past the fields, draped on the terrain. */
  const pathGeo = useMemo(() => {
    const rnd = mulberry32(seed ^ 0x2ab1)
    const geos: THREE.BufferGeometry[] = []
    const dirs = [rnd() * Math.PI * 2, rnd() * Math.PI * 2]
    for (const dir of dirs) {
      const pts: Vec2[] = []
      let x = city.x + Math.cos(dir) * 34
      let z = city.z + Math.sin(dir) * 34
      for (let i = 0; i < 4; i++) {
        pts.push({ x, z })
        const bend = (rnd() - 0.5) * 0.9
        x += Math.cos(dir + bend) * (24 + rnd() * 16)
        z += Math.sin(dir + bend) * (24 + rnd() * 16)
      }
      const path = buildPath(pts, true)
      if (path.length < 2) continue
      const ribbon = new THREE.BufferGeometry()
      const verts: number[] = []
      const push = (p: Vec2) => verts.push(p.x, height(p.x, p.z) + 1.1, p.z)
      let prevA: Vec2 | null = null
      let prevB: Vec2 | null = null
      for (let i = 0; i < path.length; i++) {
        const prev = path[Math.max(0, i - 1)]
        const next = path[Math.min(path.length - 1, i + 1)]
        const dx = next.x - prev.x
        const dz = next.z - prev.z
        const len = Math.hypot(dx, dz) || 1
        const nx = (-dz / len) * 3.2
        const nz = (dx / len) * 3.2
        const a: Vec2 = { x: path[i].x - nx, z: path[i].z - nz }
        const b: Vec2 = { x: path[i].x + nx, z: path[i].z + nz }
        if (prevA && prevB) {
          push(prevA)
          push(a)
          push(b)
          push(prevA)
          push(b)
          push(prevB)
        }
        prevA = a
        prevB = b
      }
      ribbon.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
      ribbon.computeVertexNormals()
      geos.push(ribbon)
    }
    return geos
  }, [city.x, city.z, seed, height])

  useEffect(() => () => pathGeo.forEach((g) => g.dispose()), [pathGeo])

  /* Tree clumps beyond the fields. */
  const trees = useMemo(() => {
    const rnd = mulberry32(seed ^ 0x91c7)
    const out: { x: number; z: number; s: number; hue: number }[] = []
    const count = 14 + Math.floor(rnd() * 10)
    for (let i = 0; i < count; i++) {
      const angle = rnd() * Math.PI * 2
      const dist = 135 + rnd() * 70
      out.push({
        x: city.x + Math.cos(angle) * dist,
        z: city.z + Math.sin(angle) * dist,
        s: 0.7 + rnd() * 0.8,
        hue: rnd(),
      })
    }
    return out
  }, [city.x, city.z, seed])

  const crownRef = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = crownRef.current
    if (!mesh) return
    const dummy = new THREE.Object3D()
    const color = new THREE.Color()
    trees.forEach((tree, i) => {
      dummy.position.set(tree.x, height(tree.x, tree.z) + 8 * tree.s, tree.z)
      dummy.rotation.set(0, tree.hue * Math.PI, 0)
      dummy.scale.set(tree.s * (1 + tree.hue * 0.35), tree.s * (1.1 + tree.hue * 0.4), tree.s)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
      color.setHSL(0.27 + tree.hue * 0.05, 0.34, 0.21 + tree.hue * 0.12)
      color.offsetHSL(st.hue, st.sat - 1, st.light)
      mesh.setColorAt(i, color)
    })
    mesh.count = trees.length
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [trees, height, st])

  if (!plots.length) return null

  return (
    <group>
      <mesh geometry={fieldGeo} material={FIELD_MAT} receiveShadow renderOrder={11} raycast={() => null} />
      {pathGeo.map((geo, i) => (
        <mesh key={i} geometry={geo} material={PATH_MAT} receiveShadow renderOrder={12} raycast={() => null} />
      ))}
      <instancedMesh ref={crownRef} args={[CROWN_GEO, CROWN_MAT, Math.max(1, trees.length)]} castShadow frustumCulled={false} />
    </group>
  )
}
