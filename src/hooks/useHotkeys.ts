import { useEffect } from 'react'
import { useEditor } from '../store/editor'

export function useHotkeys(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }

      const store = useEditor.getState()
      const mod = e.ctrlKey || e.metaKey

      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) store.redo()
        else store.undo()
        return
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        store.redo()
        return
      }

      if (e.key === 'Escape') {
        store.cancelDraft()
        store.setRoadStart(null)
        store.setSelection(null)
        return
      }
      if (e.key === 'Enter') {
        if (store.riverDraft) store.closeRiverDraft()
        else if (store.draft) store.closeDraft()
        return
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        if (store.activeHandle) store.deleteActiveHandle()
        else store.deleteSelection()
        return
      }
      if (e.key === 'Home' || (!mod && !e.altKey && e.key.toLowerCase() === 'f')) {
        store.resetView()
        return
      }
      if (!mod && !e.altKey) {
        if (e.key === '1') store.setTool('select')
        else if (e.key === '2') store.setTool('city')
        else if (e.key === '3') store.setTool('road')
        else if (e.key === '5') store.setTool('river')
        else if (e.key === '4') store.setTool('area')
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
