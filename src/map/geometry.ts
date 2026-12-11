import * as THREE from 'three'
import type { Area, City, Road, Vec2 } from './types'
import { fbm2, mulberry32 } from './util'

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

/**
 * Clustered scatter: uniform candidates are kept only where low-frequency noise
 * is above a threshold, so forests read as groves with clearings instead of an
 * even carpet. `edgeMargin` thins the rim so canopies fade out naturally.
 */
export function scatterClustered(
  polygon: Vec2[],
  holes: Vec2[][],
  count: number,
  seed: number,
  edgeMargin = 0,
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
  const limit = count * 90
  for (let guard = 0; guard < limit && out.length < count; guard++) {
    const p = { x: minX + rnd() * (maxX - minX), z: minZ + rnd() * (maxZ - minZ) }
    if (!pointInArea(p, polygon, holes)) continue
    const n = fbm2(p.x / 330, p.z / 330, seed ^ 0x9e37)
    if (n < 0.45) continue
    if (edgeMargin > 0 && distanceToBoundary(p, polygon) < edgeMargin) continue
    out.push(p)
  }
  return out
}

/** Minimum distance from a point to any polygon edge. */
function distanceToBoundary(p: Vec2, polygon: Vec2[]): number {
  let best = Infinity
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const d = distanceToSegment(p, polygon[j], polygon[i])
    if (d < best) best = d
  }
  return best
}

/**
 * Inward polygon offset (miter, clamped). Used for shallow-water bands along
 * coasts and lakes. Falls back to the original ring when the offset degenerates.
 */
export function insetPolygon(points: Vec2[], margin: number): Vec2[] {
  if (points.length < 3 || margin <= 0) return points
  const n = points.length
  let area2 = 0
  for (let i = 0, j = n - 1; i < n; j = i++) {
    area2 += points[j].x * points[i].z - points[i].x * points[j].z
  }
  const ccw = area2 > 0
  const out: Vec2[] = []
  const absMargin = Math.abs(margin)
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n]
    const p = points[i]
    const next = points[(i + 1) % n]
    let d1x = p.x - prev.x
    let d1z = p.z - prev.z
    let d2x = next.x - p.x
    let d2z = next.z - p.z
    const l1 = Math.hypot(d1x, d1z) || 1
    const l2 = Math.hypot(d2x, d2z) || 1
    d1x /= l1
    d1z /= l1
    d2x /= l2
    d2z /= l2
    const n1x = ccw ? -d1z : d1z
    const n1z = ccw ? d1x : -d1x
    const n2x = ccw ? -d2z : d2z
    const n2z = ccw ? d2x : -d2x
    let bx = n1x + n2x
    let bz = n1z + n2z
    const bl = Math.hypot(bx, bz) || 1
    bx /= bl
    bz /= bl
    const dot = Math.max(0.25, bx * n1x + bz * n1z)
    const m = Math.sign(margin) * Math.min(absMargin / dot, absMargin * 2.6)
    out.push({ x: p.x + bx * m, z: p.z + bz * m })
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

/**
 * Thin, flat ribbon following a polyline. Used for road surfaces.
 *
 * `lift` raises the ribbon above the terrain. When a `height` sampler is given,
 * every vertex (including both lateral edges) is draped onto the terrain, so
 * ribbons hug hills instead of tunneling through them; without one the path's
 * own Y is reused.
 */
export function ribbonGeometry(
  points: THREE.Vector3[],
  width: number,
  lift: number,
  height?: (x: number, z: number) => number,
): THREE.BufferGeometry {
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

    const lx = p.x + nx * half
    const lz = p.z + nz * half
    const rx = p.x - nx * half
    const rz = p.z - nz * half
    const yL = (height ? height(lx, lz) : p.y) + lift
    const yR = (height ? height(rx, rz) : p.y) + lift

    positions.push(lx, yL, lz)
    positions.push(rx, yR, rz)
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

/** Split every polyline segment longer than `maxEdge` into equal parts. */
export function subdividePolyline(points: Vec2[], maxEdge = 160): Vec2[] {
  if (points.length < 2) return points
  const out: Vec2[] = [points[0]]
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    const steps = Math.max(1, Math.ceil(len / maxEdge))
    for (let s = 1; s <= steps; s++) {
      out.push({ x: a.x + ((b.x - a.x) * s) / steps, z: a.z + ((b.z - a.z) * s) / steps })
    }
  }
  return out
}

/**
 * Drape a flat polygon geometry onto the terrain: triangles are subdivided
 * (longest-edge midpoint splits) until every edge is at most `maxEdge`, then
 * each vertex is lifted to `height(x, z) + lift`. Without the subdivision the
 * sparse earcut triangles interpolate straight across valleys and disappear.
 */
export function drapeGeometry(
  geo: THREE.BufferGeometry,
  height: (x: number, z: number) => number,
  lift: number,
  maxEdge = 160,
): THREE.BufferGeometry {
  const flat = geo.index ? geo.toNonIndexed() : geo
  const src = flat.attributes.position.array as ArrayLike<number>
  let tri: number[] = Array.from(src)

  const edgeLen = (ax: number, az: number, bx: number, bz: number) =>
    Math.hypot(bx - ax, bz - az)

  // Longest-edge midpoint subdivision; each split halves the longest edge of
  // one triangle, so the loop terminates quickly. Guard keeps it bounded.
  for (let guard = 0; guard < 14; guard++) {
    const next: number[] = []
    let changed = false
    for (let i = 0; i < tri.length; i += 9) {
      const ax = tri[i], ay = tri[i + 1], az = tri[i + 2]
      const bx = tri[i + 3], by = tri[i + 4], bz = tri[i + 5]
      const cx = tri[i + 6], cy = tri[i + 7], cz = tri[i + 8]
      const eAB = edgeLen(ax, az, bx, bz)
      const eBC = edgeLen(bx, bz, cx, cz)
      const eCA = edgeLen(cx, cz, ax, az)
      const longest = Math.max(eAB, eBC, eCA)
      if (longest <= maxEdge) {
        next.push(ax, ay, az, bx, by, bz, cx, cy, cz)
        continue
      }
      changed = true
      if (longest === eAB) {
        const mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2
        next.push(ax, ay, az, mx, my, mz, cx, cy, cz)
        next.push(mx, my, mz, bx, by, bz, cx, cy, cz)
      } else if (longest === eBC) {
        const mx = (bx + cx) / 2, my = (by + cy) / 2, mz = (bz + cz) / 2
        next.push(bx, by, bz, mx, my, mz, ax, ay, az)
        next.push(mx, my, mz, cx, cy, cz, ax, ay, az)
      } else {
        const mx = (cx + ax) / 2, my = (cy + ay) / 2, mz = (cz + az) / 2
        next.push(cx, cy, cz, mx, my, mz, bx, by, bz)
        next.push(mx, my, mz, ax, ay, az, bx, by, bz)
      }
    }
    tri = next
    if (!changed) break
  }

  for (let i = 0; i < tri.length; i += 3) {
    tri[i + 1] = height(tri[i], tri[i + 2]) + lift
  }

  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3))
  out.computeVertexNormals()
  if (flat !== geo) flat.dispose()
  return out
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
