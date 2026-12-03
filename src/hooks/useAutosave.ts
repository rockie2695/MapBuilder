import { useEffect } from 'react'
import { useEditor } from '../store/editor'

const STORAGE_KEY = 'mapbuilder.doc.v1'

export function useAutosave(): void {
  const doc = useEditor((s) => s.doc)

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(doc))
      } catch {
        /* storage may be full or unavailable */
      }
    }, 600)
    return () => clearTimeout(timer)
  }, [doc])
}
