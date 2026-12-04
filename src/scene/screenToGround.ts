import * as THREE from 'three'

const raycaster = new THREE.Raycaster()
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const ndc = new THREE.Vector2()
const hit = new THREE.Vector3()
const origin = new THREE.Vector3()
const direction = new THREE.Vector3()
const sample = new THREE.Vector3()

export type HeightSampler = (x: number, z: number) => number

/**
 * Convert a browser pointer position into a point on the ground.
 * With a height sampler the ray is marched onto the terrain surface, so
 * picking stays exact on a heightmap; without it the flat y=0 plane is used.
 */
export function screenToGround(
  clientX: number,
  clientY: number,
  camera: THREE.Camera,
  el: HTMLElement,
  height?: HeightSampler,
): { x: number; z: number } | null {
  const rect = el.getBoundingClientRect()
  if (rect.width === 0 || rect.height === 0) return null
  ndc.set(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1,
  )
  raycaster.setFromCamera(ndc, camera)

  if (!height) {
    if (!raycaster.ray.intersectPlane(plane, hit)) return null
    return { x: hit.x, z: hit.z }
  }

  // March along the ray and bisect the sign change of (rayY - terrainY).
  origin.copy(raycaster.ray.origin)
  direction.copy(raycaster.ray.direction)

  const at = (t: number) => {
    sample.copy(direction).multiplyScalar(t).add(origin)
    return sample.y - height(sample.x, sample.z)
  }

  const flat = raycaster.ray.intersectPlane(plane, hit)
  if (!flat) return null
  const t0 = origin.distanceTo(hit)
  const f0 = at(t0)
  const step = Math.max(30, t0 * 0.02)
  let ta = t0
  let fa = f0
  let tb = t0
  let fb = f0
  for (let i = 1; i <= 60; i++) {
    tb = t0 + i * step
    fb = at(tb)
    if (fa === 0) return { x: hit.x, z: hit.z }
    if (fa * fb <= 0) break
    ta = tb
    fa = fb
    tb = t0 - i * step
    fb = at(tb)
    if (fa * fb <= 0) break
  }
  if (fa * fb > 0) return { x: hit.x, z: hit.z }

  for (let i = 0; i < 24; i++) {
    const tm = (ta + tb) / 2
    const fm = at(tm)
    if (fa * fm <= 0) {
      tb = tm
      fb = fm
    } else {
      ta = tm
      fa = fm
    }
  }
  const t = (ta + tb) / 2
  sample.copy(direction).multiplyScalar(t).add(origin)
  return { x: sample.x, z: sample.z }
}