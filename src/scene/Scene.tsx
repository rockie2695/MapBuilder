import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import { Ground } from './Ground'
import { CityLayer } from './CityLayer'
import { RoadLayer } from './RoadLayer'
import { RiverLayer } from './RiverLayer'
import { AreaLayer } from './AreaLayer'
import { Handles } from './Handles'
import { AreaDraft } from './AreaDraft'
import { RiverDraft } from './RiverDraft'
import { CameraRig } from './CameraRig'
import { Interaction } from './Interaction'
import { rendererRef } from './rendererRef'

export function Scene() {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      gl={{ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' }}
      camera={{ position: [0, 3000, 2600], fov: 42, near: 20, far: 20000 }}
      onCreated={({ gl }) => {
        gl.setClearColor('#1c1814')
        gl.shadowMap.type = THREE.PCFShadowMap
        rendererRef.gl = gl
      }}
    >
      <fogExp2 attach="fog" args={['#1c1814', 0.00011]} />

      <ambientLight intensity={1.2} color="#ffe9c7" />
      <hemisphereLight args={['#ffeccd', '#3a2f22', 0.6]} />
      <directionalLight
        castShadow
        position={[-1600, 2600, 1500]}
        intensity={2.3}
        color="#ffd9a3"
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
      <directionalLight position={[1800, 1400, -1600]} intensity={0.55} color="#a9cbe8" />

      <Ground />

      <AreaLayer />
      <RiverLayer />
      <RoadLayer />
      <CityLayer />
      <Handles />
      <AreaDraft />
      <RiverDraft />

      <CameraRig />
      <Interaction />
    </Canvas>
  )
}
