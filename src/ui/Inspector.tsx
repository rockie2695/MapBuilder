import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useEditor } from '../store/editor'
import {
  AREA_KINDS,
  CITY_KINDS,
  ROAD_KINDS,
  type Area,
  type AreaKind,
  type City,
  type CityKind,
  type Road,
  type RoadKind,
  type River,
} from '../map/types'
import { polygonArea, longestSegmentIndex } from '../map/geometry'
import { AREA_KIND_KEY, CITY_KIND_KEY, ROAD_KIND_KEY } from '../i18n'
import {
  colorInput,
  dangerButton,
  fieldLabel,
  hintBox,
  metaLine,
  panelButton,
  panelTitle,
  rangeInput,
  selectInput,
  sectionTitle,
  textInput,
} from './styles'

const DOT: Record<string, string> = {
  city: 'bg-[#f0d9a4]',
  town: 'bg-[#c9a06a]',
  port: 'bg-[#7fc4d8]',
  road: 'bg-gold',
  river: 'bg-[#5b9cc0]',
  forest: 'bg-[#4f8a58]',
  mountain: 'bg-[#a08869]',
  water: 'bg-[#5b9cc0]',
  desert: 'bg-[#d2b071]',
  grass: 'bg-[#8fa05a]',
}

export function Inspector() {
  const { t } = useTranslation()
  const selection = useEditor((s) => s.selection)
  const doc = useEditor((s) => s.doc)

  const city = selection?.type === 'city' ? doc.cities.find((c) => c.id === selection.id) : undefined
  const road = selection?.type === 'road' ? doc.roads.find((r) => r.id === selection.id) : undefined
  const river = selection?.type === 'river' ? doc.rivers.find((r) => r.id === selection.id) : undefined
  const area = selection?.type === 'area' ? doc.areas.find((a) => a.id === selection.id) : undefined

  return (
    <aside
      className={`inspector-scroll absolute top-3.5 right-3.5 bottom-[58px] z-10 flex w-[296px] flex-col gap-3 overflow-y-auto rounded-[14px] border border-line p-4 pt-[18px] shadow-[0_18px_46px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,238,196,0.07)] backdrop-blur-[10px] max-[900px]:w-[250px]`}
      style={{ background: 'linear-gradient(180deg, rgba(41,33,25,0.95), rgba(23,18,14,0.96))' }}
    >
      {!selection && (
        <>
          <h2 className={panelTitle}>{t('inspector.overview')}</h2>
          <TextField
            label={t('fields.name')}
            value={doc.meta.name}
            onCommit={(name) => useEditor.getState().setDocName(name)}
          />
          <div className="grid grid-cols-4 gap-2">
            <Stat value={doc.cities.length} label={t('inspector.stats.cities')} />
            <Stat value={doc.roads.length} label={t('inspector.stats.roads')} />
            <Stat value={doc.rivers.length} label={t('inspector.stats.rivers')} />
            <Stat value={doc.areas.length} label={t('inspector.stats.areas')} />
          </div>
          <h3 className={sectionTitle}>{t('inspector.tipsTitle')}</h3>
          <ul className="m-0 flex flex-col gap-1.5 pl-4 text-xs leading-relaxed text-muted">
            <li>
              <b className="font-semibold text-text-warm">{t('inspector.tips.panDrag')}</b>{' '}
              {t('inspector.tips.panRest')}
              <b className="font-semibold text-text-warm">{t('inspector.tips.orbitDrag')}</b>{' '}
              {t('inspector.tips.orbitRest')}
            </li>
            <li>
              <b className="font-semibold text-text-warm">{t('inspector.tips.zoomDrag')}</b>{' '}
              {t('inspector.tips.zoomRest')}
            </li>
            <li>{t('inspector.tips.city')}</li>
            <li>{t('inspector.tips.road')}</li>
            <li>{t('inspector.tips.river')}</li>
            <li>{t('inspector.tips.area')}</li>
            <li>
              {t('inspector.tips.via')}
            </li>
            <li>
              <b className="font-semibold text-text-warm">Delete</b> / <b className="font-semibold text-text-warm">Ctrl+Z</b>{' '}
              — {t('inspector.tips.remove')}
            </li>
          </ul>
        </>
      )}

      {city && <CityPanel city={city} />}
      {road && <RoadPanel road={road} />}
      {river && <RiverPanel river={river} />}
      {area && <AreaPanel area={area} />}
    </aside>
  )
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5 rounded-[10px] border border-line bg-black/[0.22] px-1 py-2.5">
      <b className="text-lg text-gold-bright tabular-nums">{value}</b>
      <span className="text-[11px] text-muted">{label}</span>
    </div>
  )
}

function Circle({ kind }: { kind: string }) {
  return <span className={`size-[9px] rounded-full shadow-[0_0_0_3px_rgba(255,255,255,0.06)] ${DOT[kind] ?? 'bg-muted'}`} />
}

function CityPanel({ city }: { city: City }) {
  const { t } = useTranslation()
  const patch = useEditor((s) => s.patchCity)
  const patchLive = useEditor((s) => s.patchCityLive)
  const remove = () => useEditor.getState().deleteSelection()

  return (
    <>
      <h2 className={panelTitle}>
        <Circle kind={city.kind} /> {t('inspector.city.heading')}
      </h2>
      <TextField label={t('fields.name')} value={city.name} onCommit={(name) => patch(city.id, { name })} />
      <SelectField
        label={t('fields.type')}
        value={city.kind}
        options={CITY_KINDS.map((k) => ({ value: k, label: t(CITY_KIND_KEY[k]) }))}
        onChange={(kind) => patch(city.id, { kind: kind as CityKind })}
      />
      <RangeField
        label={t('fields.size')}
        value={city.size}
        min={0.5}
        max={2.4}
        step={0.05}
        onChange={(size) => patchLive(city.id, { size })}
      />
      <ColorField label={t('fields.color')} value={city.color} onChange={(color) => patchLive(city.id, { color })} />
      <div className={metaLine}>
        X {Math.round(city.x)} · Z {Math.round(city.z)}
      </div>
      <button className={dangerButton} onClick={remove}>
        {t('inspector.city.remove')}
      </button>
    </>
  )
}

function RoadPanel({ road }: { road: Road }) {
  const { t } = useTranslation()
  const patch = useEditor((s) => s.patchRoad)
  const patchLive = useEditor((s) => s.patchRoadLive)
  const remove = () => useEditor.getState().deleteSelection()

  const addMidpoint = () => {
    const store = useEditor.getState()
    const a = store.doc.cities.find((c) => c.id === road.a)
    const b = store.doc.cities.find((c) => c.id === road.b)
    if (!a || !b) return
    const anchors = [a, ...road.via, b]
    const best = longestSegmentIndex(anchors)
    const from = anchors[best]
    const to = anchors[best + 1]
    store.insertViaAt(road.id, { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 })
  }

  return (
    <>
      <h2 className={panelTitle}>
        <Circle kind="road" /> {t('inspector.road.heading')}
      </h2>
      <SelectField
        label={t('fields.type')}
        value={road.kind}
        options={ROAD_KINDS.map((k) => ({ value: k, label: t(ROAD_KIND_KEY[k]) }))}
        onChange={(kind) => patch(road.id, { kind: kind as RoadKind })}
      />
      <RangeField
        label={t('fields.width')}
        value={road.width}
        min={6}
        max={40}
        step={1}
        format={(v) => `${Math.round(v)}`}
        onChange={(width) => patchLive(road.id, { width })}
      />
      <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-text-warm select-none">
        <input
          type="checkbox"
          className="size-[15px] accent-gold"
          checked={road.smooth}
          onChange={(e) => patch(road.id, { smooth: e.target.checked })}
        />
        <span>{t('fields.smooth')}</span>
      </label>
      <div className={metaLine}>{t('inspector.road.midpoints', { count: road.via.length })}</div>
      <button className={panelButton} onClick={addMidpoint}>
        {t('inspector.road.addMidpoint')}
      </button>
      <p className={hintBox}>{t('inspector.road.hint')}</p>
      <button className={dangerButton} onClick={remove}>
        {t('inspector.road.remove')}
      </button>
    </>
  )
}

function RiverPanel({ river }: { river: River }) {
  const { t } = useTranslation()
  const patch = useEditor((s) => s.patchRiver)
  const patchLive = useEditor((s) => s.patchRiverLive)
  const remove = () => useEditor.getState().deleteSelection()

  const addMidpoint = () => {
    const store = useEditor.getState()
    const best = longestSegmentIndex(river.points)
    const from = river.points[best]
    const to = river.points[best + 1]
    if (!from || !to) return
    store.insertRiverPointAt(river.id, { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 })
  }

  return (
    <>
      <h2 className={panelTitle}>
        <Circle kind="river" /> {t('inspector.river.heading')}
      </h2>
      <TextField label={t('fields.name')} value={river.name} onCommit={(name) => patch(river.id, { name })} />
      <RangeField
        label={t('fields.riverWidth')}
        value={river.width}
        min={6}
        max={80}
        step={1}
        format={(v) => `${Math.round(v)}`}
        onChange={(width) => patchLive(river.id, { width })}
      />
      <RangeField
        label={t('fields.opacity')}
        value={river.opacity}
        min={0.15}
        max={1}
        step={0.02}
        format={(v) => `${Math.round(v * 100)}%`}
        onChange={(opacity) => patchLive(river.id, { opacity })}
      />
      <ColorField label={t('fields.color')} value={river.color} onChange={(color) => patchLive(river.id, { color })} />
      <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-text-warm select-none">
        <input
          type="checkbox"
          className="size-[15px] accent-gold"
          checked={river.smooth}
          onChange={(e) => patch(river.id, { smooth: e.target.checked })}
        />
        <span>{t('fields.smooth')}</span>
      </label>
      <div className={metaLine}>{t('inspector.river.midpoints', { count: river.points.length })}</div>
      <button className={panelButton} onClick={addMidpoint}>
        {t('inspector.river.addMidpoint')}
      </button>
      <p className={hintBox}>{t('inspector.river.hint')}</p>
      <button className={dangerButton} onClick={remove}>
        {t('inspector.river.remove')}
      </button>
    </>
  )
}

function AreaPanel({ area }: { area: Area }) {
  const { t } = useTranslation()
  const patch = useEditor((s) => s.patchArea)
  const patchLive = useEditor((s) => s.patchAreaLive)
  const remove = () => useEditor.getState().deleteSelection()
  const size = Math.round(polygonArea(area.polygon))

  return (
    <>
      <h2 className={panelTitle}>
        <Circle kind={area.kind} /> {t('inspector.area.heading')}
      </h2>
      <TextField label={t('fields.name')} value={area.name} onCommit={(name) => patch(area.id, { name })} />
      <SelectField
        label={t('fields.type')}
        value={area.kind}
        options={AREA_KINDS.map((k) => ({ value: k, label: t(AREA_KIND_KEY[k]) }))}
        onChange={(kind) => patch(area.id, { kind: kind as AreaKind })}
      />
      <RangeField
        label={t('fields.density')}
        value={area.density}
        min={0}
        max={1}
        step={0.02}
        format={(v) => `${Math.round(v * 100)}%`}
        onChange={(density) => patchLive(area.id, { density })}
      />
      <RangeField
        label={t('fields.opacity')}
        value={area.opacity}
        min={0.1}
        max={1}
        step={0.02}
        format={(v) => `${Math.round(v * 100)}%`}
        onChange={(opacity) => patchLive(area.id, { opacity })}
      />
      <ColorField label={t('fields.color')} value={area.color} onChange={(color) => patchLive(area.id, { color })} />
      <div className={metaLine}>{t('inspector.area.meta', { count: area.polygon.length, size })}</div>
      <p className={hintBox}>{t('inspector.area.hint')}</p>
      <button className={dangerButton} onClick={remove}>
        {t('inspector.area.remove')}
      </button>
    </>
  )
}

/* ---------- small fields ---------- */

function TextField({
  label,
  value,
  onCommit,
}: {
  label: string
  value: string
  onCommit: (v: string) => void
}) {
  const [local, setLocal] = useState(value)
  const [synced, setSynced] = useState(value)
  if (synced !== value) {
    setSynced(value)
    setLocal(value)
  }
  return (
    <label className="flex flex-col gap-1.5">
      <span className={fieldLabel}>{label}</span>
      <input
        type="text"
        className={textInput}
        value={local}
        onChange={(e) => setLocal(e.target.value)}
        onBlur={() => {
          if (local !== value) onCommit(local)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        }}
      />
    </label>
  )
}

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: { value: string; label: string }[]
  onChange: (v: string) => void
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className={fieldLabel}>{label}</span>
      <select className={selectInput} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}

function RangeField({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  format?: (v: number) => string
  onChange: (v: number) => void
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className={fieldLabel}>
        {label}
        <em className="text-[11px] text-gold not-italic tabular-nums">
          {format ? format(value) : value.toFixed(2)}
        </em>
      </span>
      <input
        type="range"
        className={rangeInput}
        value={value}
        min={min}
        max={max}
        step={step}
        onPointerDown={() => useEditor.getState().beginDrag()}
        onFocus={() => useEditor.getState().beginDrag()}
        onPointerUp={() => useEditor.getState().endDrag()}
        onBlur={() => useEditor.getState().endDrag()}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  )
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (v: string) => void
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className={fieldLabel}>{label}</span>
      <input
        type="color"
        className={colorInput}
        value={value}
        onPointerDown={() => useEditor.getState().beginDrag()}
        onFocus={() => useEditor.getState().beginDrag()}
        onPointerUp={() => useEditor.getState().endDrag()}
        onBlur={() => useEditor.getState().endDrag()}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}
