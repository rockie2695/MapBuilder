import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import { Ground } from './Ground'
import { Underlay } from './Underlay'
import { CityLayer, CityPreview } from './CityLayer'
import { RoadLayer } from './RoadLayer'
import { RoadDraft } from './RoadDraft'
import { RiverLayer } from './RiverLayer'
import { AreaLayer } from './AreaLayer'
import { Handles } from './Handles'
import { AreaDraft } from './AreaDraft'
import { RiverDraft } from './RiverDraft'
import { PeakLayer } from './PeakLayer'
import { LightingRig } from './LightingRig'
import { CameraRig } from './CameraRig'
import { Interaction } from './Interaction'
import { SceneLabels } from './SceneLabels'
import { rendererRef } from './rendererRef'
import { PROBE } from './probe'

export function Scene() {
  return (
    <>
      <Canvas
      shadows
      dpr={[1, 2]}
      gl={{ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' }}
      camera={{ position: [0, 3000, 2600], fov: 42, near: 20, far: 20000 }}
      onCreated={({ gl, scene, camera }) => {
        gl.setClearColor('#1c1814')
        gl.shadowMap.type = THREE.PCFShadowMap
        rendererRef.gl = gl
        rendererRef.scene = scene
        rendererRef.camera = camera
      }}
    >
      <fogExp2 attach="fog" args={['#1c1814', 0.00011]} />

      <LightingRig />

      <Ground />
      <Underlay />

      {!PROBE.has('noareas') && <AreaLayer />}
      {!PROBE.has('norivers') && <RiverLayer />}
      {!PROBE.has('noroads') && <RoadLayer />}
      {!PROBE.has('nocities') && <CityLayer />}
      {!PROBE.has('nopeaks') && <PeakLayer />}
      <Handles />
      <AreaDraft />
      <RiverDraft />
      <RoadDraft />
      <CityPreview />

      <CameraRig />
      <Interaction />
      </Canvas>

      <SceneLabels />
    </>
  )
}
