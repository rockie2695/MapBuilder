import type { Camera, Scene, WebGLRenderer } from 'three'

/** Handles to the live renderer / scene / camera, used by export actions. */
export const rendererRef: {
  gl: WebGLRenderer | null
  scene: Scene | null
  camera: Camera | null
} = { gl: null, scene: null, camera: null }