import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { useEditor } from '../store/editor'
import { screenToGround } from './screenToGround'
import { worldHeight } from '../map/terrain'
import { clearDragTarget, getDragTarget } from './dragState'

/** Translates window-level pointer movement into live document edits. */
export function Interaction() {
  const { camera, gl } = useThree()

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const world = useEditor.getState().doc.world
      const ground = screenToGround(e.clientX, e.clientY, camera, gl.domElement, worldHeight(world))
      if (!ground) return
      const store = useEditor.getState()
      if (store.tool !== 'select') store.setCursor(ground)
      const drag = getDragTarget()
      if (!drag) return
      if (drag.kind === 'city') {
        store.moveCityLive(drag.id, ground.x, ground.z)
      } else if (drag.kind === 'via') {
        store.moveViaLive(drag.roadId, drag.index, ground)
      } else if (drag.kind === 'riverPoint') {
        store.moveRiverPointLive(drag.riverId, drag.index, ground)
      } else if (drag.kind === 'peak') {
        store.movePeakLive(drag.id, ground.x, ground.z)
      } else {
        store.moveVertexLive(drag.areaId, drag.index, ground)
      }
    }

    const finish = () => {
      if (!getDragTarget()) return
      clearDragTarget()
      useEditor.getState().endDrag()
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
    }
  }, [camera, gl])

  return null
}
