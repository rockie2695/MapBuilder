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

function setMeta(selector: string, content: string): void {
  let element = document.head.querySelector<HTMLMetaElement>(selector)
  if (!element) {
    element = document.createElement('meta')
    const property = selector.match(/\[(?:property|name)="([^"]+)"\]/)?.[1]
    if (!property) return
    element.setAttribute(selector.includes('property=') ? 'property' : 'name', property)
    document.head.appendChild(element)
  }
  element.setAttribute('content', content)
}

/** Keep <html lang>, the tab title and social metadata in sync with the UI language. */
function useDocumentLanguage(): void {
  const { t, i18n } = useTranslation()
  const language = (i18n.language as Language) || 'sc'
  useEffect(() => {
    const title = t('brand')
    const description = t('seo.description')
    document.documentElement.lang = LANG_TAG[language] ?? language
    document.title = title
    setMeta('meta[name="description"]', description)
    setMeta('meta[property="og:title"]', title)
    setMeta('meta[property="og:description"]', description)
    setMeta('meta[property="og:locale"]', LANG_TAG[language] ?? language)
    setMeta('meta[name="twitter:title"]', title)
    setMeta('meta[name="twitter:description"]', description)
  }, [language, t])
}

export default function App() {
  const { t } = useTranslation()
  const inspectorOpen = useEditor((s) => s.inspectorOpen)
  const setInspectorOpen = useEditor((s) => s.setInspectorOpen)

  useAutosave()
  useHotkeys()
  useDropImport()
  useDocumentLanguage()

  return (
    <div className="fixed inset-0 overflow-clip">
      <h1 className="sr-only">{t('brand')}</h1>
      <p className="sr-only">{t('seo.description')}</p>

      <main className="absolute inset-0" aria-label={t('brand')}>
        <Scene />
      </main>

      <div className="pointer-events-none absolute inset-0 z-[2] bg-[radial-gradient(ellipse_at_50%_45%,rgba(0,0,0,0)_42%,rgba(8,5,3,0.5)_100%)]" />

      {inspectorOpen && (
        <button
          className="absolute inset-0 z-30 hidden cursor-default bg-black/45 backdrop-blur-[2px] max-[1023px]:block"
          aria-label={t('actions.close')}
          onClick={() => setInspectorOpen(false)}
        />
      )}

      <Toolbar />
      <Inspector />
      <StatusBar />
    </div>
  )
}
