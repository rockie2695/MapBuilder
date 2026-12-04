import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useEditor } from '../store/editor'
import { screenToGround } from './screenToGround'
import { worldHeight } from '../map/terrain'
import { clamp } from '../map/util'
import { DEFAULT_VIEW_DIST, MAX_VIEW_DIST, MIN_VIEW_DIST } from '../map/types'

const MIN_DIST = MIN_VIEW_DIST
const MAX_DIST = MAX_VIEW_DIST
const MIN_PHI = 0.34
const MAX_PHI = 1.16
const DEFAULT_PHI = 0.94
const DEFAULT_DIST = DEFAULT_VIEW_DIST

interface CameraState {
  target: THREE.Vector3
  theta: number
  phi: number
  dist: number
}

/**
 * Hand-rolled camera controller:
 *  - right drag (or middle drag) pans along the ground
 *  - middle drag / alt+left drag orbits
 *  - wheel zooms toward the cursor
 */
export function CameraRig() {
  const { camera, gl } = useThree()
  const resetToken = useEditor((s) => s.viewResetToken)
  const focusRequest = useEditor((s) => s.focusRequest)
  const zoomRequest = useEditor((s) => s.zoomRequest)
  const state = useRef<CameraState>({
    target: new THREE.Vector3(0, 0, 0),
    theta: 0,
    phi: DEFAULT_PHI,
    dist: useEditor.getState().viewDist || DEFAULT_DIST,
  })

  useEffect(() => {
    if (resetToken === 0) return
    const s = state.current
    s.target.set(0, 0, 0)
    s.theta = 0
    s.phi = DEFAULT_PHI
    s.dist = DEFAULT_DIST
    useEditor.getState().setViewDist(DEFAULT_DIST)
  }, [resetToken])

  /* Focus requests come from the object list in the inspector. */
  useEffect(() => {
    if (!focusRequest) return
    const s = state.current
    s.target.set(focusRequest.x, 0, focusRequest.z)
    s.dist = Math.min(Math.max(s.dist, 700), 1800)
    useEditor.getState().setViewDist(s.dist)
  }, [focusRequest])

  /* Zoom requests come from the status bar slider. */
  useEffect(() => {
    if (!zoomRequest) return
    const s = state.current
    s.dist = clamp(zoomRequest.dist, MIN_DIST, MAX_DIST)
    useEditor.getState().setViewDist(s.dist)
  }, [zoomRequest])

  useEffect(() => {
    const el = gl.domElement
    const s = state.current
    let mode: 'pan' | 'rotate' | null = null
    let lastX = 0
    let lastY = 0
    let activePointer = -1
    const touches = new Map<number, { x: number; y: number }>()
    let pinchDist = 0
    let pinchMid = { x: 0, y: 0 }

    const panBy = (dx: number, dy: number) => {
      const perspective = camera as THREE.PerspectiveCamera
      const scale =
        (2 * Math.tan(THREE.MathUtils.degToRad(perspective.fov / 2)) * s.dist) /
        Math.max(1, el.clientHeight)
      const forward = new THREE.Vector3()
      camera.getWorldDirection(forward)
      forward.y = 0
      if (forward.lengthSq() < 1e-6) forward.set(0, 0, -1)
      forward.normalize()
      const right = new THREE.Vector3()
        .crossVectors(forward, new THREE.Vector3(0, 1, 0))
        .normalize()

      s.target.addScaledVector(right, -dx * scale)
      // Vertical pan is inverted on purpose: dragging down should pull the map down
      // (grab-the-paper feel) instead of pushing the world forward.
      s.target.addScaledVector(forward, (dy * scale) / Math.max(0.35, Math.sin(s.phi)))
      const bound = Math.max(400, useEditor.getState().doc.world.size / 2 - 250)
      s.target.x = clamp(s.target.x, -bound, bound)
      s.target.z = clamp(s.target.z, -bound, bound)
    }

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (touches.size >= 2) {
          mode = null
          const [p, q] = [...touches.values()]
          pinchDist = Math.hypot(q.x - p.x, q.y - p.y)
          pinchMid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }
          el.setPointerCapture(e.pointerId)
          e.preventDefault()
        }
        return
      }
      if (e.button === 2 || e.button === 1) {
        mode = e.button === 1 ? 'rotate' : 'pan'
      } else if (e.button === 0 && e.altKey) {
        mode = 'rotate'
      } else {
        return
      }
      lastX = e.clientX
      lastY = e.clientY
      activePointer = e.pointerId
      el.setPointerCapture(e.pointerId)
      el.style.cursor = mode === 'pan' ? 'grabbing' : 'move'
      e.preventDefault()
    }

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        if (!touches.has(e.pointerId)) return
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (touches.size >= 2) {
          const [p, q] = [...touches.values()]
          const distance = Math.max(1, Math.hypot(q.x - p.x, q.y - p.y))
          const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }
          if (pinchDist > 0) {
            const next = clamp(s.dist * (pinchDist / distance), MIN_DIST, MAX_DIST)
            if (Math.abs(next - s.dist) > 0.5) {
              s.dist = next
              useEditor.getState().setViewDist(next)
            }
          }
          panBy(mid.x - pinchMid.x, mid.y - pinchMid.y)
          pinchDist = distance
          pinchMid = mid
          e.preventDefault()
        }
        return
      }
      if (!mode || e.pointerId !== activePointer) return
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      lastX = e.clientX
      lastY = e.clientY

      if (mode === 'rotate') {
        s.theta -= dx * 0.005
        s.phi = clamp(s.phi - dy * 0.004, MIN_PHI, MAX_PHI)
        return
      }

      panBy(dx, dy)
    }

    const endMode = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        touches.delete(e.pointerId)
        if (touches.size < 2) pinchDist = 0
        if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId)
        return
      }
      if (!mode) return
      mode = null
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId)
      el.style.cursor = ''
    }

    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const factor = Math.exp(e.deltaY * 0.0012)
      const next = clamp(s.dist * factor, MIN_DIST, MAX_DIST)
      if (Math.abs(next - s.dist) < 0.5) return
      const world = useEditor.getState().doc.world
      const ground = screenToGround(e.clientX, e.clientY, camera, el, worldHeight(world))
      if (ground) {
        const k = next / s.dist
        s.target.x = ground.x + (s.target.x - ground.x) * k
        s.target.z = ground.z + (s.target.z - ground.z) * k
      }
      s.dist = next
      useEditor.getState().setViewDist(next)
    }

    const onContextMenu = (e: Event) => e.preventDefault()

    el.addEventListener('pointerdown', onPointerDown)
    el.addEventListener('pointermove', onPointerMove)
    el.addEventListener('pointerup', endMode)
    el.addEventListener('pointercancel', endMode)
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('contextmenu', onContextMenu)

    return () => {
      el.removeEventListener('pointerdown', onPointerDown)
      el.removeEventListener('pointermove', onPointerMove)
      el.removeEventListener('pointerup', endMode)
      el.removeEventListener('pointercancel', endMode)
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('contextmenu', onContextMenu)
    }
  }, [camera, gl])

  useFrame(() => {
    const s = state.current
    const horizontal = s.dist * Math.sin(s.phi)
    camera.position.set(
      s.target.x + horizontal * Math.sin(s.theta),
      s.dist * Math.cos(s.phi),
      s.target.z + horizontal * Math.cos(s.theta),
    )
    camera.lookAt(s.target.x, 0, s.target.z)
  })

  return null
}
