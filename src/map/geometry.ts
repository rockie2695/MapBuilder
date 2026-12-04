import * as THREE from 'three'
import type { Area, City, Road, Vec2 } from './types'
import { mulberry32 } from './util'

export function pointInPolygon(p: Vec2, poly: Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) {
      inside = !inside
    }
  }
  return inside
}

export function pointInArea(p: Vec2, polygon: Vec2[], holes: Vec2[][]): boolean {
  if (!pointInPolygon(p, polygon)) return false
  for (const hole of holes) {
    if (pointInPolygon(p, hole)) return false
  }
  return true
}

export function polygonArea(poly: Vec2[]): number {
  let sum = 0
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    sum += (poly[j].x + poly[i].x) * (poly[j].z - poly[i].z)
  }
  return Math.abs(sum / 2)
}

export function polygonCentroid(poly: Vec2[]): Vec2 {
  let x = 0
  let z = 0
  for (const p of poly) {
    x += p.x
    z += p.z
  }
  return { x: x / poly.length, z: z / poly.length }
}

/** Rejection sampling inside the polygon (holes respected). Deterministic by seed. */
export function scatterPoints(
  polygon: Vec2[],
  holes: Vec2[][],
  count: number,
  seed: number,
): Vec2[] {
  if (polygon.length < 3 || count <= 0) return []
  const rnd = mulberry32(seed)
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (const p of polygon) {
    if (p.x < minX) minX = p.x
    if (p.x > maxX) maxX = p.x
    if (p.z < minZ) minZ = p.z
    if (p.z > maxZ) maxZ = p.z
  }

  const out: Vec2[] = []
  const limit = count * 40
  for (let guard = 0; guard < limit && out.length < count; guard++) {
    const p = { x: minX + rnd() * (maxX - minX), z: minZ + rnd() * (maxZ - minZ) }
    if (pointInArea(p, polygon, holes)) out.push(p)
  }
  return out
}

/** Build a smooth (Catmull-Rom) or polyline path between two cities through optional via points. */
export function buildPath(points: Vec2[], smooth: boolean): THREE.Vector3[] {
  const anchors = points.map((p) => new THREE.Vector3(p.x, 0, p.z))
  if (anchors.length < 2) return anchors

  if (anchors.length === 2) {
    const steps = smooth ? 12 : 1
    const out: THREE.Vector3[] = []
    for (let i = 0; i <= steps; i++) out.push(anchors[0].clone().lerp(anchors[1], i / steps))
    return out
  }

  if (!smooth) {
    const out: THREE.Vector3[] = []
    for (let i = 0; i < anchors.length - 1; i++) {
      const A = anchors[i]
      const B = anchors[i + 1]
      const steps = 10
      for (let s = 0; s < steps; s++) out.push(A.clone().lerp(B, s / steps))
    }
    out.push(anchors[anchors.length - 1].clone())
    return out
  }

  const curve = new THREE.CatmullRomCurve3(anchors, false, 'centripetal', 0.5)
  const samples = Math.max(48, anchors.length * 22)
  return curve.getPoints(samples)
}

export function buildRoadPath(a: Vec2, via: Vec2[], b: Vec2, smooth: boolean): THREE.Vector3[] {
  return buildPath([a, ...via, b], smooth)
}

/** Resolve both road endpoints, each either a city or a free-standing point. */
export function roadEndpoints(road: Road, cities: City[]): { a: Vec2; b: Vec2 } | null {
  const byId = new Map(cities.map((city) => [city.id, city]))
  const a = road.a ? byId.get(road.a) : road.start
  const b = road.b ? byId.get(road.b) : road.end
  if (!a || !b) return null
  return { a, b }
}

/** Chaikin corner cutting: keeps the vertices as handles but rounds the outline. */
export function roundedPolygon(points: Vec2[], iterations = 2): Vec2[] {
  let current = points
  for (let pass = 0; pass < iterations; pass++) {
    if (current.length < 3) break
    const next: Vec2[] = []
    for (let i = 0; i < current.length; i++) {
      const p = current[i]
      const q = current[(i + 1) % current.length]
      next.push({ x: p.x * 0.75 + q.x * 0.25, z: p.z * 0.75 + q.z * 0.25 })
      next.push({ x: p.x * 0.25 + q.x * 0.75, z: p.z * 0.25 + q.z * 0.75 })
    }
    current = next
  }
  return current
}

export function areaOutline(area: Area): Vec2[] {
  return area.rounded ? roundedPolygon(area.polygon) : area.polygon
}

export function areaHoleOutlines(area: Area): Vec2[][] {
  return area.rounded ? area.holes.map((hole) => roundedPolygon(hole)) : area.holes
}

/** Thin, flat ribbon following a polyline. Used for road surfaces. */
export function ribbonGeometry(points: THREE.Vector3[], width: number, y: number): THREE.BufferGeometry {
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const half = width / 2
  const n = points.length
  let travelled = 0

  for (let i = 0; i < n; i++) {
    const p = points[i]
    const prev = points[Math.max(0, i - 1)]
    const next = points[Math.min(n - 1, i + 1)]
    const dx = next.x - prev.x
    const dz = next.z - prev.z
    const len = Math.hypot(dx, dz) || 1
    const nx = -dz / len
    const nz = dx / len

    if (i > 0) travelled += p.distanceTo(points[i - 1])

    positions.push(p.x + nx * half, y, p.z + nz * half)
    positions.push(p.x - nx * half, y, p.z - nz * half)
    uvs.push(0, travelled / width, 1, travelled / width)

    if (i < n - 1) {
      const k = i * 2
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function distanceToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x
  const dz = b.z - a.z
  const lenSq = dx * dx + dz * dz
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.z - a.z)
  let t = ((p.x - a.x) * dx + (p.z - a.z) * dz) / lenSq
  t = Math.max(0, Math.min(1, t))
  return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz))
}

/** Index of the anchor segment ([A, ...via, B]) closest to the point. */
export function nearestSegmentIndex(anchors: Vec2[], p: Vec2): number {
  let best = 0
  let bestDist = Infinity
  for (let i = 0; i < anchors.length - 1; i++) {
    const d = distanceToSegment(p, anchors[i], anchors[i + 1])
    if (d < bestDist) {
      bestDist = d
      best = i
    }
  }
  return best
}

/** Index of the longest segment in an open polyline. */
export function longestSegmentIndex(points: Vec2[]): number {
  let best = 0
  let bestLen = -1
  for (let i = 0; i < points.length - 1; i++) {
    const len = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].z - points[i].z)
    if (len > bestLen) {
      bestLen = len
      best = i
    }
  }
  return best
}

/** Flat polygon (with optional holes) lying on the XZ plane, facing up. */
export function shapeGeometryFromPolygon(polygon: Vec2[], holes: Vec2[][] = []): THREE.BufferGeometry {
  const shape = new THREE.Shape()
  polygon.forEach((p, i) => {
    if (i === 0) shape.moveTo(p.x, -p.z)
    else shape.lineTo(p.x, -p.z)
  })
  shape.closePath()
  for (const hole of holes) {
    const path = new THREE.Path()
    hole.forEach((p, i) => {
      if (i === 0) path.moveTo(p.x, -p.z)
      else path.lineTo(p.x, -p.z)
    })
    path.closePath()
    shape.holes.push(path)
  }
  const geo = new THREE.ShapeGeometry(shape)
  geo.rotateX(-Math.PI / 2)
  return geo
}

export function isSelfIntersecting(poly: Vec2[]): boolean {
  const n = poly.length
  const seg = (a: Vec2, b: Vec2, c: Vec2, d: Vec2) => {
    const cross = (p: Vec2, q: Vec2, r: Vec2) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x)
    const d1 = cross(a, b, c)
    const d2 = cross(a, b, d)
    const d3 = cross(c, d, a)
    const d4 = cross(c, d, b)
    return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0))
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      if (seg(poly[i], poly[(i + 1) % n], poly[j], poly[(j + 1) % n])) return true
    }
  }
  return false
}
