import * as THREE from 'three'

const raycaster = new THREE.Raycaster()
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const ndc = new THREE.Vector2()
const hit = new THREE.Vector3()

/** Convert a browser pointer position into a point on the y=0 ground plane. */
export function screenToGround(
  clientX: number,
  clientY: number,
  camera: THREE.Camera,
  el: HTMLElement,
): { x: number; z: number } | null {
  const rect = el.getBoundingClientRect()
  if (rect.width === 0 || rect.height === 0) return null
  ndc.set(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1,
  )
  raycaster.setFromCamera(ndc, camera)
  if (!raycaster.ray.intersectPlane(plane, hit)) return null
  return { x: hit.x, z: hit.z }
}
