import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import { Ground } from './Ground'
import { Underlay } from './Underlay'
import { CityLayer, CityPreview } from './CityLayer'
import { RoadLayer } from './RoadLayer'
import { RoadDraft } from './RoadDraft'
import { RiverLayer } from './RiverLayer'
import { AreaLayer } from './AreaLayer'
import { WaterEdges } from './WaterEdges'
import { Handles } from './Handles'
import { AreaDraft } from './AreaDraft'
import { RiverDraft } from './RiverDraft'
import { PeakLayer } from './PeakLayer'
import { LeaderLayer } from './LeaderLayer'
import { LightingRig } from './LightingRig'
import { CameraRig } from './CameraRig'
import { Interaction } from './Interaction'
import { SceneLabels } from './SceneLabels'
import { rendererRef } from './rendererRef'
import { PROBE } from './probe'
import { WaterAnimation } from './water'
import { useEditor } from '../store/editor'

export function Scene() {
  const layers = useEditor((s) => s.layers)
  return (
    <>
      <Canvas
      className="touch-none"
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
      <WaterAnimation />

      <Ground />
      <Underlay />

      {layers.areas && !PROBE.has('noareas') && (
        <>
          <AreaLayer showVegetation={layers.vegetation} />
          <WaterEdges />
        </>
      )}
      {layers.rivers && !PROBE.has('norivers') && <RiverLayer />}
      {layers.roads && !PROBE.has('noroads') && <RoadLayer />}
      {layers.cities && !PROBE.has('nocities') && <CityLayer />}
      {layers.leaders && !PROBE.has('noleaders') && <LeaderLayer />}
      {layers.peaks && !PROBE.has('nopeaks') && <PeakLayer />}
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
