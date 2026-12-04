import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useEditor } from '../store/editor'
import { LIGHTING } from './lighting'

/** Applies the selected atmosphere to lights, fog and clear color. */
export function LightingRig() {
  const { scene, gl } = useThree()
  const lighting = useEditor((s) => s.lighting)

  useEffect(() => {
    const p = LIGHTING[lighting]
    gl.setClearColor(p.sky)
    // Mutating three.js scene objects (not React state) is safe here.
    // eslint-disable-next-line react/immutability
    const fog = scene.fog as THREE.FogExp2 | null
    if (fog) {
      // eslint-disable-next-line react/immutability
      fog.color.set(p.fog)
      // eslint-disable-next-line react/immutability
      fog.density = p.fogDensity
    }
  }, [scene, gl, lighting])

  const p = LIGHTING[lighting]

  return (
    <>
      <ambientLight intensity={p.ambient} color={p.ambientColor} />
      <hemisphereLight args={[p.hemiSky, p.hemiGround, p.hemi]} />
      <directionalLight
        castShadow
        position={p.sunPosition}
        intensity={p.sun}
        color={p.sunColor}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-2800}
        shadow-camera-right={2800}
        shadow-camera-top={2800}
        shadow-camera-bottom={-2800}
        shadow-camera-near={200}
        shadow-camera-far={9000}
        shadow-bias={-0.0004}
        shadow-normalBias={2}
      />
      <directionalLight position={[1800, 1400, -1600]} intensity={p.fill} color={p.fillColor} />
    </>
  )
}