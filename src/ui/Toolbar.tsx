import { useRef, useState } from 'react'
import type { ChangeEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useEditor } from '../store/editor'
import {
  AREA_KINDS,
  CITY_KINDS,
  MOUNTAIN_VARIANTS,
  ROAD_KINDS,
  soldierModelCount,
  type AreaKind,
  type CityKind,
  type MountainVariant,
  type RoadKind,
  type Tool,
} from '../map/types'
import {
  TOOL_KEY,
  areaKindLabel,
  CITY_KIND_KEY,
  MOUNTAIN_VARIANT_KEY,
  ROAD_KIND_KEY,
  LANGUAGES,
  type Language,
} from '../i18n'
import { rendererRef } from '../scene/rendererRef'
import { TEMPLATE_IDS } from '../map/templates'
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
  { id: 'terrain', key: '6' },
  { id: 'leader', key: '7' },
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

function OptionsDivider() {
  return <div className="mx-1 h-5 w-px shrink-0 bg-line" />
}

function OptionLabel({ children }: { children: ReactNode }) {
  return <span className="shrink-0 text-[11px] tracking-[1px] whitespace-nowrap text-muted">{children}</span>
}

function OptionToggle({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      className={`${toolbarButton} ${subtleToolbarButton} ${
        active ? `${activeSubtleButton} border-gold/50 bg-gold/15` : ''
      }`}
      aria-pressed={active}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

function CheckOption({
  checked,
  onChange,
  children,
}: {
  checked: boolean
  onChange: (value: boolean) => void
  children: ReactNode
}) {
  return (
    <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[9px] border border-transparent px-1.5 py-1 text-[12px] whitespace-nowrap text-text-warm select-none">
      <input
        type="checkbox"
        className="size-[14px] accent-gold"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {children}
    </label>
  )
}

export function Toolbar() {
  const { t, i18n } = useTranslation()
  const tool = useEditor((s) => s.tool)
  const areaKind = useEditor((s) => s.areaKind)
  const undoDepth = useEditor((s) => s.undoStack.length)
  const redoDepth = useEditor((s) => s.redoStack.length)
  const inspectorOpen = useEditor((s) => s.inspectorOpen)
  const fileRef = useRef<HTMLInputElement>(null)
  const [moreOpen, setMoreOpen] = useState(false)
  const [templatesOpen, setTemplatesOpen] = useState(false)

  const toggleTool = useEditor((s) => s.toggleTool)
  const setAreaKind = useEditor((s) => s.setAreaKind)
  const undo = useEditor((s) => s.undo)
  const redo = useEditor((s) => s.redo)
  const resetView = useEditor((s) => s.resetView)
  const setInspectorOpen = useEditor((s) => s.setInspectorOpen)

  const cityKind = useEditor((s) => s.cityKind)
  const citySize = useEditor((s) => s.citySize)
  const cityColor = useEditor((s) => s.cityColor)
  const cityRot = useEditor((s) => s.cityRot)
  const setCityKind = useEditor((s) => s.setCityKind)
  const setCitySize = useEditor((s) => s.setCitySize)
  const setCityColor = useEditor((s) => s.setCityColor)
  const setCityRot = useEditor((s) => s.setCityRot)

  const roadKind = useEditor((s) => s.roadKind)
  const roadWidth = useEditor((s) => s.roadWidth)
  const roadSmooth = useEditor((s) => s.roadSmooth)
  const setRoadKind = useEditor((s) => s.setRoadKind)
  const setRoadWidth = useEditor((s) => s.setRoadWidth)
  const setRoadSmooth = useEditor((s) => s.setRoadSmooth)

  const riverWidth = useEditor((s) => s.riverWidth)
  const riverOpacity = useEditor((s) => s.riverOpacity)
  const riverSmooth = useEditor((s) => s.riverSmooth)
  const setRiverWidth = useEditor((s) => s.setRiverWidth)
  const setRiverOpacity = useEditor((s) => s.setRiverOpacity)
  const setRiverSmooth = useEditor((s) => s.setRiverSmooth)

  const roadSnap = useEditor((s) => s.roadSnap)
  const setRoadSnap = useEditor((s) => s.setRoadSnap)

  const areaRounded = useEditor((s) => s.areaRounded)
  const areaColor = useEditor((s) => s.areaColor)
  const mountainVariant = useEditor((s) => s.mountainVariant)
  const setAreaRounded = useEditor((s) => s.setAreaRounded)
  const setAreaColor = useEditor((s) => s.setAreaColor)
  const setMountainVariant = useEditor((s) => s.setMountainVariant)

  const peakHeight = useEditor((s) => s.peakHeight)
  const peakRadius = useEditor((s) => s.peakRadius)
  const setPeakHeight = useEditor((s) => s.setPeakHeight)
  const setPeakRadius = useEditor((s) => s.setPeakRadius)

  const leaderName = useEditor((s) => s.leaderName)
  const leaderSoldiers = useEditor((s) => s.leaderSoldiers)
  const leaderColor = useEditor((s) => s.leaderColor)
  const setLeaderName = useEditor((s) => s.setLeaderName)
  const setLeaderSoldiers = useEditor((s) => s.setLeaderSoldiers)
  const setLeaderColor = useEditor((s) => s.setLeaderColor)

  const exportJson = () => {
    const doc = useEditor.getState().doc
    download(`${safeName(doc.meta.name)}.json`, JSON.stringify(doc, null, 2))
  }

  const exportPng = () => {
    const gl = rendererRef.gl
    const scene = rendererRef.scene
    const camera = rendererRef.camera
    if (!gl || !scene || !camera) return

    // Render one extra frame at 3x so the PNG is sharp on zoomed-in views.
    const ratio = gl.getPixelRatio()
    gl.setPixelRatio(3)
    gl.render(scene, camera)
    const url = gl.domElement.toDataURL('image/png')
    gl.setPixelRatio(ratio)
    gl.render(scene, camera)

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
    setTemplatesOpen(true)
    setMoreOpen(false)
  }

  const applyTemplate = (id: (typeof TEMPLATE_IDS)[number]) => {
    useEditor.getState().applyTemplate(id)
    setTemplatesOpen(false)
  }

  const switchLanguage = (code: Language) => {
    void i18n.changeLanguage(code)
    setMoreOpen(false)
  }

  const options = (() => {
    if (tool === 'city') {
      return (
        <>
          <OptionLabel>{t('fields.type')}</OptionLabel>
          {CITY_KINDS.map((kind: CityKind) => (
            <OptionToggle key={kind} active={cityKind === kind} onClick={() => setCityKind(kind)}>
              {t(CITY_KIND_KEY[kind])}
            </OptionToggle>
          ))}
          <OptionsDivider />
          <OptionLabel>{t('fields.size')}</OptionLabel>
          <input
            type="range"
            aria-label={t('fields.size')}
            className="w-24 accent-gold"
            min={0.5}
            max={2.4}
            step={0.05}
            value={citySize}
            onChange={(e) => setCitySize(Number(e.target.value))}
          />
          <span className="w-9 text-[11px] text-gold tabular-nums">{citySize.toFixed(2)}</span>
          <OptionsDivider />
          <OptionLabel>{t('fields.color')}</OptionLabel>
          <input
            type="color"
            aria-label={t('fields.color')}
            className="h-7 w-9 cursor-pointer rounded border border-line bg-black/25 p-0.5 [color-scheme:dark]"
            value={cityColor}
            onChange={(e) => setCityColor(e.target.value)}
          />
          <OptionsDivider />
          <OptionLabel>{t('fields.rotate')}</OptionLabel>
          <input
            type="range"
            aria-label={t('fields.rotate')}
            className="w-24 accent-gold"
            min={0}
            max={360}
            step={5}
            value={cityRot}
            onChange={(e) => setCityRot(Number(e.target.value))}
          />
          <span className="w-9 text-[11px] text-gold tabular-nums">{Math.round(cityRot)}°</span>
        </>
      )
    }
    if (tool === 'road') {
      return (
        <>
          <OptionLabel>{t('fields.type')}</OptionLabel>
          {ROAD_KINDS.map((kind: RoadKind) => (
            <OptionToggle key={kind} active={roadKind === kind} onClick={() => setRoadKind(kind)}>
              {t(ROAD_KIND_KEY[kind])}
            </OptionToggle>
          ))}
          <OptionsDivider />
          <OptionLabel>{t('fields.width')}</OptionLabel>
          <input
            type="range"
            aria-label={t('fields.width')}
            className="w-24 accent-gold"
            min={6}
            max={40}
            step={1}
            value={roadWidth}
            onChange={(e) => setRoadWidth(Number(e.target.value))}
          />
          <span className="w-7 text-[11px] text-gold tabular-nums">{Math.round(roadWidth)}</span>
          <OptionsDivider />
          <CheckOption checked={roadSmooth} onChange={setRoadSmooth}>
            {t('fields.smooth')}
          </CheckOption>
          <OptionsDivider />
          <CheckOption checked={roadSnap} onChange={setRoadSnap}>
            {t('fields.roadSnap')}
          </CheckOption>
        </>
      )
    }
    if (tool === 'river') {
      return (
        <>
          <OptionLabel>{t('fields.riverWidth')}</OptionLabel>
          <input
            type="range"
            aria-label={t('fields.riverWidth')}
            className="w-24 accent-gold"
            min={6}
            max={80}
            step={1}
            value={riverWidth}
            onChange={(e) => setRiverWidth(Number(e.target.value))}
          />
          <span className="w-7 text-[11px] text-gold tabular-nums">{Math.round(riverWidth)}</span>
          <OptionsDivider />
          <OptionLabel>{t('fields.opacity')}</OptionLabel>
          <input
            type="range"
            aria-label={t('fields.opacity')}
            className="w-20 accent-gold"
            min={0.15}
            max={1}
            step={0.02}
            value={riverOpacity}
            onChange={(e) => setRiverOpacity(Number(e.target.value))}
          />
          <span className="w-9 text-[11px] text-gold tabular-nums">{Math.round(riverOpacity * 100)}%</span>
          <OptionsDivider />
          <CheckOption checked={riverSmooth} onChange={setRiverSmooth}>
            {t('fields.smooth')}
          </CheckOption>
        </>
      )
    }
    if (tool === 'area') {
      return (
        <>
          <OptionLabel>{t('fields.type')}</OptionLabel>
          {AREA_KINDS.map((kind: AreaKind) => (
            <OptionToggle key={kind} active={areaKind === kind} onClick={() => setAreaKind(kind)}>
              {areaKindLabel(kind)}
            </OptionToggle>
          ))}
          {areaKind === 'mountain' && (
            <>
              <OptionsDivider />
              <OptionLabel>{t('fields.variant')}</OptionLabel>
              {MOUNTAIN_VARIANTS.map((variant: MountainVariant) => (
                <OptionToggle
                  key={variant}
                  active={mountainVariant === variant}
                  onClick={() => setMountainVariant(variant)}
                >
                  {t(MOUNTAIN_VARIANT_KEY[variant])}
                </OptionToggle>
              ))}
            </>
          )}
          <OptionsDivider />
          <OptionLabel>{t('fields.color')}</OptionLabel>
          <input
            type="color"
            aria-label={t('fields.color')}
            className="h-7 w-9 shrink-0 cursor-pointer rounded border border-line bg-black/25 p-0.5 [color-scheme:dark]"
            value={areaColor}
            onChange={(e) => setAreaColor(e.target.value)}
          />
          <OptionsDivider />
          <CheckOption checked={areaRounded} onChange={setAreaRounded}>
            {t('fields.rounded')}
          </CheckOption>
        </>
      )
    }
    if (tool === 'terrain') {
      return (
        <>
          <OptionLabel>{t('fields.peakHeight')}</OptionLabel>
          <input
            type="range"
            aria-label={t('fields.peakHeight')}
            className="w-24 accent-gold"
            min={-300}
            max={900}
            step={10}
            value={peakHeight}
            onChange={(e) => setPeakHeight(Number(e.target.value))}
          />
          <span className="w-12 text-[11px] text-gold tabular-nums">
            {peakHeight > 0 ? `+${Math.round(peakHeight)}` : Math.round(peakHeight)}
          </span>
          <OptionsDivider />
          <OptionLabel>{t('fields.peakRadius')}</OptionLabel>
          <input
            type="range"
            aria-label={t('fields.peakRadius')}
            className="w-24 accent-gold"
            min={150}
            max={3000}
            step={50}
            value={peakRadius}
            onChange={(e) => setPeakRadius(Number(e.target.value))}
          />
          <span className="w-10 text-[11px] text-gold tabular-nums">{Math.round(peakRadius)}</span>
        </>
      )
    }
    if (tool === 'leader') {
      return (
        <>
          <OptionLabel>{t('fields.name')}</OptionLabel>
          <input
            type="text"
            aria-label={t('fields.name')}
            className="w-28 rounded-[9px] border border-line bg-black/25 px-2 py-1 text-[12px] text-text-warm outline-none focus:border-gold/50"
            value={leaderName}
            placeholder={t('inspector.leader.heading')}
            onChange={(e) => setLeaderName(e.target.value)}
          />
          <OptionsDivider />
          <OptionLabel>{t('fields.soldiers')}</OptionLabel>
          <input
            type="number"
            aria-label={t('fields.soldiers')}
            className="w-24 rounded-[9px] border border-line bg-black/25 px-2 py-1 text-[12px] text-text-warm tabular-nums outline-none focus:border-gold/50"
            min={1}
            max={1000000}
            step={100}
            value={leaderSoldiers}
            onChange={(e) => setLeaderSoldiers(Number(e.target.value))}
          />
          <span className="text-[11px] text-gold tabular-nums" title={t('fields.soldiers')}>
            ≈ {soldierModelCount(leaderSoldiers)}
          </span>
          <OptionsDivider />
          <OptionLabel>{t('fields.color')}</OptionLabel>
          <input
            type="color"
            aria-label={t('fields.color')}
            className="h-7 w-9 shrink-0 cursor-pointer rounded border border-line bg-black/25 p-0.5 [color-scheme:dark]"
            value={leaderColor}
            onChange={(e) => setLeaderColor(e.target.value)}
          />
        </>
      )
    }
    return null
  })()

  return (
    <header
      className="absolute top-3.5 right-[326px] left-3.5 z-20 flex flex-col gap-1.5 rounded-[14px] border border-line bg-[linear-gradient(180deg,rgba(41,33,25,0.95),rgba(23,18,14,0.96))] px-2.5 py-2 shadow-[0_16px_40px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,238,196,0.07)] backdrop-blur-[10px] max-[1023px]:top-2.5 max-[1023px]:right-2.5 max-[1023px]:left-2.5 max-[640px]:gap-1"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="flex items-baseline gap-2 px-1 max-[1180px]:hidden">
          <span className="text-[15px] text-gold">✦</span>
          <span className="font-lore text-[15px] tracking-[2px] whitespace-nowrap text-gold-bright">
            {t('brand')}
          </span>
        </div>

        <div className="mx-0.5 self-stretch w-px bg-line max-[1180px]:hidden" />

        <div className="flex items-center gap-1">
          {TOOLS.map((item) => (
            <button
              key={item.id}
              className={`${toolbarButton} ${tool === item.id ? activeToolbarButton : ''}`}
              onClick={() => toggleTool(item.id)}
              aria-pressed={tool === item.id}
              title={t('tools.hint', { name: t(TOOL_KEY[item.id]) })}
            >
              {t(TOOL_KEY[item.id])}
              <kbd className="ml-1 rounded border border-current px-1 py-0.5 text-[10px] leading-none opacity-50 max-[640px]:hidden">
                {item.key}
              </kbd>
            </button>
          ))}
        </div>

        <div className="flex-1" />

        <div className="flex items-center gap-1 max-[640px]:hidden">
          <button className={toolbarButton} onClick={undo} disabled={!undoDepth} title={t('actions.undoTitle')}>
            {t('actions.undo')}
          </button>
          <button className={toolbarButton} onClick={redo} disabled={!redoDepth} title={t('actions.redoTitle')}>
            {t('actions.redo')}
          </button>
        </div>

        <div className="mx-0.5 self-stretch w-px bg-line max-[640px]:hidden" />

        <div className="flex items-center gap-1 max-[640px]:hidden">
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

        <div className="mx-0.5 self-stretch w-px bg-line max-[640px]:hidden" />

        <div className="flex items-center gap-1 max-[640px]:hidden">
          <button
            className={`${toolbarButton} lg:hidden!`}
            onClick={() => setInspectorOpen(!inspectorOpen)}
            aria-expanded={inspectorOpen}
            title={t('actions.inspector')}
          >
            {t('actions.inspector')}
          </button>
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

        <button
          className={`${toolbarButton} sm:hidden!`}
          onClick={() => setMoreOpen(!moreOpen)}
          aria-expanded={moreOpen}
        >
          {t('actions.more')}
        </button>
      </div>

      {moreOpen && (
        <div
          className="absolute top-full right-0 z-30 mt-2 hidden w-52 flex-col gap-1 rounded-xl border border-line bg-[linear-gradient(180deg,rgba(41,33,25,0.98),rgba(23,18,14,0.98))] p-2 shadow-[0_18px_46px_rgba(0,0,0,0.55)] max-[640px]:flex"
        >
          <button className={`${toolbarButton} w-full justify-start`} onClick={() => { setInspectorOpen(true); setMoreOpen(false) }}>
            {t('actions.inspector')}
          </button>
          <div className="my-1 h-px bg-line" />
          <button className={`${toolbarButton} w-full justify-start`} onClick={() => { undo(); setMoreOpen(false) }} disabled={!undoDepth}>
            {t('actions.undo')}
          </button>
          <button className={`${toolbarButton} w-full justify-start`} onClick={() => { redo(); setMoreOpen(false) }} disabled={!redoDepth}>
            {t('actions.redo')}
          </button>
          <button className={`${toolbarButton} w-full justify-start`} onClick={() => { resetView(); setMoreOpen(false) }}>
            {t('actions.view')}
          </button>
          <button className={`${toolbarButton} w-full justify-start`} onClick={() => { exportJson(); setMoreOpen(false) }}>
            {t('actions.exportJson')}
          </button>
          <button className={`${toolbarButton} w-full justify-start`} onClick={() => { exportPng(); setMoreOpen(false) }}>
            {t('actions.snapshot')}
          </button>
          <button className={`${toolbarButton} w-full justify-start`} onClick={() => { fileRef.current?.click(); setMoreOpen(false) }}>
            {t('actions.import')}
          </button>
          <button className={`${toolbarButton} w-full justify-start`} onClick={() => { handleNew(); setMoreOpen(false) }}>
            {t('actions.create')}
          </button>
          <div className="my-1 h-px bg-line" />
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
        </div>
      )}

      {templatesOpen && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4"
          onClick={() => setTemplatesOpen(false)}
        >
          <div
            className="flex w-[min(94vw,460px)] flex-col gap-3 rounded-[14px] border border-line bg-[linear-gradient(180deg,rgba(41,33,25,0.98),rgba(23,18,14,0.98))] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.6)]"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="m-0 font-lore text-base tracking-[2px] text-gold-bright">
              {t('dialogs.templates')}
            </h3>
            <p className="m-0 text-[12px] leading-relaxed text-muted">{t('dialogs.templatesHint')}</p>
            <div className="flex flex-col gap-1.5">
              {TEMPLATE_IDS.map((id) => (
                <button
                  key={id}
                  className="flex cursor-pointer flex-col items-start gap-0.5 rounded-[10px] border border-line bg-black/25 px-3 py-2 text-left transition-colors hover:border-gold/50 hover:bg-black/40"
                  onClick={() => applyTemplate(id)}
                >
                  <b className="text-[13px] font-semibold text-text-warm">{t(`templates.${id}.name`)}</b>
                  <span className="text-[11.5px] leading-relaxed text-muted">{t(`templates.${id}.desc`)}</span>
                </button>
              ))}
            </div>
            <button
              className={`${toolbarButton} self-end`}
              onClick={() => setTemplatesOpen(false)}
            >
              {t('dialogs.cancel')}
            </button>
          </div>
        </div>
      )}

      {options && (
        <div className="flex items-center gap-1.5 overflow-x-auto border-t border-line/70 pt-1.5 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {options}
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleFile}
      />
    </header>
  )
}
