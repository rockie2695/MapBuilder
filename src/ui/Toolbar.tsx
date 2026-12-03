import { useRef } from 'react'
import type { ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useEditor } from '../store/editor'
import { AREA_KINDS, type AreaKind, type Tool } from '../map/types'
import { TOOL_KEY, areaKindLabel, LANGUAGES, type Language } from '../i18n'
import { rendererRef } from '../scene/rendererRef'
import {
  activeSubtleButton,
  activeToolbarButton,
  subtleToolbarButton,
  toolbarButton,
} from './styles'

const TOOLS: { id: Tool; key: string }[] = [
  { id: 'select', key: '1' },
  { id: 'city', key: '2' },
  { id: 'road', key: '3' },
  { id: 'river', key: '5' },
  { id: 'area', key: '4' },
]

function download(filename: string, content: string, mime = 'application/json'): void {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function safeName(name: string): string {
  return (name || 'map').replace(/[\\/:*?"<>|]/g, '_')
}

export function Toolbar() {
  const { t, i18n } = useTranslation()
  const tool = useEditor((s) => s.tool)
  const areaKind = useEditor((s) => s.areaKind)
  const undoDepth = useEditor((s) => s.undoStack.length)
  const redoDepth = useEditor((s) => s.redoStack.length)
  const fileRef = useRef<HTMLInputElement>(null)

  const setTool = useEditor((s) => s.setTool)
  const setAreaKind = useEditor((s) => s.setAreaKind)
  const undo = useEditor((s) => s.undo)
  const redo = useEditor((s) => s.redo)
  const resetView = useEditor((s) => s.resetView)
  const newDoc = useEditor((s) => s.newDoc)

  const exportJson = () => {
    const doc = useEditor.getState().doc
    download(`${safeName(doc.meta.name)}.json`, JSON.stringify(doc, null, 2))
  }

  const exportPng = () => {
    const gl = rendererRef.gl
    if (!gl) return
    const url = gl.domElement.toDataURL('image/png')
    const link = document.createElement('a')
    link.href = url
    link.download = `${safeName(useEditor.getState().doc.meta.name)}.png`
    link.click()
  }

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      useEditor.getState().importJson(text)
    } catch (err) {
      alert(t('dialogs.importFailed', { message: (err as Error).message }))
    }
  }

  const handleNew = () => {
    if (confirm(t('dialogs.create'))) newDoc()
  }

  const switchLanguage = (code: Language) => {
    void i18n.changeLanguage(code)
  }

  return (
    <header
      className={`absolute top-3.5 right-[326px] left-3.5 z-10 flex flex-wrap items-center justify-start gap-1.5 rounded-[14px] border border-line px-2.5 py-2 shadow-[0_16px_40px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,238,196,0.07)] backdrop-blur-[10px] max-[900px]:right-[278px]`}
      style={{ background: 'linear-gradient(180deg, rgba(41,33,25,0.95), rgba(23,18,14,0.96))' }}
    >
      <div className="flex items-baseline gap-2 px-1">
        <span className="text-[15px] text-gold">✦</span>
        <span className="font-['Songti_SC','SimSun','Noto_Serif_SC',serif] text-[15px] tracking-[2px] whitespace-nowrap text-gold-bright">
          {t('brand')}
        </span>
      </div>

      <div className="mx-0.5 self-stretch w-px bg-line" />

      <div className="flex items-center gap-1">
        {TOOLS.map((item) => (
          <button
            key={item.id}
            className={`${toolbarButton} ${tool === item.id ? activeToolbarButton : ''}`}
            onClick={() => setTool(item.id)}
            title={t('tools.hint', { name: t(TOOL_KEY[item.id]) })}
          >
            {t(TOOL_KEY[item.id])}
            <kbd className="ml-1 rounded border border-current px-1 py-0.5 text-[10px] leading-none opacity-50">
              {item.key}
            </kbd>
          </button>
        ))}
      </div>

      {tool === 'area' && (
        <>
          <div className="mx-0.5 self-stretch w-px bg-line" />
          <div className="flex items-center gap-1">
            {AREA_KINDS.map((kind: AreaKind) => (
              <button
                key={kind}
                className={`${toolbarButton} ${subtleToolbarButton} ${
                  areaKind === kind ? `${activeSubtleButton} border-gold/50 bg-gold/15` : ''
                }`}
                onClick={() => setAreaKind(kind)}
              >
                {areaKindLabel(kind)}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="flex-1" />

      <div className="flex items-center gap-1">
        <button className={toolbarButton} onClick={undo} disabled={!undoDepth} title={t('actions.undoTitle')}>
          {t('actions.undo')}
        </button>
        <button className={toolbarButton} onClick={redo} disabled={!redoDepth} title={t('actions.redoTitle')}>
          {t('actions.redo')}
        </button>
      </div>

      <div className="mx-0.5 self-stretch w-px bg-line" />

      <div className="flex items-center gap-1">
        {LANGUAGES.map((lang) => (
          <button
            key={lang.code}
            className={`${toolbarButton} ${subtleToolbarButton} ${
              i18n.language === lang.code ? `${activeSubtleButton} border-gold/50 bg-gold/15` : ''
            }`}
            onClick={() => switchLanguage(lang.code)}
          >
            {t(`languages.${lang.code}`)}
          </button>
        ))}
      </div>

      <div className="mx-0.5 self-stretch w-px bg-line" />

      <div className="flex items-center gap-1">
        <button className={toolbarButton} onClick={resetView} title={t('actions.viewTitle')}>
          {t('actions.view')}
        </button>
        <button className={toolbarButton} onClick={exportJson}>
          {t('actions.exportJson')}
        </button>
        <button className={toolbarButton} onClick={exportPng}>
          {t('actions.snapshot')}
        </button>
        <button className={toolbarButton} onClick={() => fileRef.current?.click()}>
          {t('actions.import')}
        </button>
        <button className={toolbarButton} onClick={handleNew}>
          {t('actions.create')}
        </button>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        style={{ display: 'none' }}
        onChange={handleFile}
      />
    </header>
  )
}
