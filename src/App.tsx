import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Scene } from './scene/Scene'
import { Toolbar } from './ui/Toolbar'
import { Inspector } from './ui/Inspector'
import { StatusBar } from './ui/StatusBar'
import { useAutosave } from './hooks/useAutosave'
import { useHotkeys } from './hooks/useHotkeys'
import { useEditor } from './store/editor'
import { LANG_TAG, type Language } from './i18n'

function useDropImport(): void {
  const { t } = useTranslation()
  useEffect(() => {
    const onDragOver = (e: DragEvent) => {
      e.preventDefault()
    }
    const onDrop = async (e: DragEvent) => {
      e.preventDefault()
      const file = e.dataTransfer?.files?.[0]
      if (!file) return
      try {
        const text = await file.text()
        useEditor.getState().importJson(text)
      } catch (err) {
        alert(t('dialogs.importFailed', { message: (err as Error).message }))
      }
    }
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [t])
}

/** Keep <html lang> and the tab title in sync with the UI language. */
function useDocumentLanguage(): void {
  const { t, i18n } = useTranslation()
  const language = (i18n.language as Language) || 'sc'
  useEffect(() => {
    document.documentElement.lang = LANG_TAG[language] ?? language
    document.title = t('brand')
  }, [language, t])
}

export default function App() {
  useAutosave()
  useHotkeys()
  useDropImport()
  useDocumentLanguage()

  return (
    <div className="fixed inset-0 overflow-hidden">
      <Scene />
      <div className="pointer-events-none absolute inset-0 z-[2] bg-[radial-gradient(ellipse_at_50%_45%,rgba(0,0,0,0)_42%,rgba(8,5,3,0.5)_100%)]" />
      <Toolbar />
      <Inspector />
      <StatusBar />
    </div>
  )
}
