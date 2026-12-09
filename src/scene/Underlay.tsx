import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { reliefHeight } from '../map/terrain'
import { useEditor } from '../store/editor'

/**
 * Optional reference image laid over the parchment ground.
 * The image is a data URL stored in `world.image`; the plane is displaced by
 * the terrain so it never sinks into a hill.
 */
export function Underlay() {
  const image = useEditor((s) => s.doc.world.image)
  const world = useEditor((s) => s.doc.world)
  const [texture, setTexture] = useState<THREE.Texture | null>(null)

  useEffect(() => {
    if (!image) return
    let alive = true
    const loader = new THREE.TextureLoader()
    loader.load(
      image.url,
      (tex) => {
        if (!alive) {
          tex.dispose()
          return
        }
        tex.colorSpace = THREE.SRGBColorSpace
        tex.anisotropy = 4
        setTexture(tex)
      },
      undefined,
      () => {
        if (alive) setTexture(null)
      },
    )
    return () => {
      alive = false
    }
  }, [image])

  useEffect(() => () => texture?.dispose(), [texture])

  const geometry = useMemo(() => {
    if (!image) return null
    // 48×48 so the image plane conforms to the hills between samples.
    const geo = new THREE.PlaneGeometry(image.w, image.h, 48, 48)
    geo.rotateX(-Math.PI / 2)
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      // rotate the offset into world space to sample the terrain correctly
      const cos = Math.cos(THREE.MathUtils.degToRad(image.rot))
      const sin = Math.sin(THREE.MathUtils.degToRad(image.rot))
      const wx = image.x + x * cos + z * sin
      const wz = image.z - x * sin + z * cos
      pos.setY(i, reliefHeight(wx, wz, world) + 4)
    }
    geo.computeVertexNormals()
    return geo
  }, [image, world])

  useEffect(() => () => geometry?.dispose(), [geometry])

  if (!image || !texture || !geometry) return null

  return (
    <mesh geometry={geometry} position={[image.x, 0, image.z]} rotation-y={THREE.MathUtils.degToRad(image.rot)} renderOrder={-1}>
      <meshBasicMaterial
        map={texture}
        transparent
        opacity={image.opacity}
        depthWrite={false}
        side={THREE.DoubleSide}
        toneMapped={false}
      />
    </mesh>
  )
}