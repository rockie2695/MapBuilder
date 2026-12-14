import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LAYER_KEYS, useEditor } from '../store/editor'
import {
  AREA_KINDS,
  CITY_KINDS,
  GRID_MAX,
  GRID_MIN,
  LIGHTING_KINDS,
  MOUNTAIN_VARIANTS,
  PEAK_HEIGHT_MAX,
  PEAK_HEIGHT_MIN,
  PEAK_RADIUS_MAX,
  PEAK_RADIUS_MIN,
  RELIEF_MAX,
  RELIEF_STEP,
  ROAD_KINDS,
  SEASON_KINDS,
  SHADOW_QUALITIES,
  soldierModelCount,
  WORLD_MAX_SIZE,
  WORLD_MIN_SIZE,
  type Area,
  type AreaKind,
  type City,
  type CityKind,
  type HeightPoint,
  type Leader,
  type Lighting,
  type MountainVariant,
  type Road,
  type RoadKind,
  type River,
  type Selection,
  type ShadowQuality,
  type Vec2,
} from '../map/types'
import { polygonArea, polygonCentroid, longestSegmentIndex, roadEndpoints } from '../map/geometry'
import { readUnderlayImage } from '../map/image'
import {
  AREA_KIND_KEY,
  CITY_KIND_KEY,
  LIGHTING_KEY,
  MOUNTAIN_VARIANT_KEY,
  ROAD_KIND_KEY,
  SEASON_KEY,
  SHADOW_QUALITY_KEY,
  areaKindLabel,
} from '../i18n'
import {
  colorInput,
  dangerButton,
  fieldLabel,
  hintBox,
  metaLine,
  panelButton,
  panelTitle,
  rangeInput,
  scrollPane,
  selectInput,
  sectionTitle,
  textInput,
} from './styles'

const DOT: Record<string, string> = {
  city: 'bg-[#f0d9a4]',
  town: 'bg-[#c9a06a]',
  port: 'bg-[#7fc4d8]',
  pass: 'bg-[#b8a88c]',
  road: 'bg-gold',
  river: 'bg-[#5b9cc0]',
  forest: 'bg-[#4f8a58]',
  mountain: 'bg-[#a08869]',
  water: 'bg-[#5b9cc0]',
  desert: 'bg-[#d2b071]',
  grass: 'bg-[#8fa05a]',
  farm: 'bg-[#c9a24a]',
  territory: 'bg-[#a4473f]',
  peak: 'bg-[#8a6a42]',
  leader: 'bg-[#d8a05a]',
}

export function Inspector() {
  const { t } = useTranslation()
  const selection = useEditor((s) => s.selection)
  const doc = useEditor((s) => s.doc)
  const inspectorOpen = useEditor((s) => s.inspectorOpen)
  const setInspectorOpen = useEditor((s) => s.setInspectorOpen)

  const city = selection?.type === 'city' ? doc.cities.find((c) => c.id === selection.id) : undefined
  const road = selection?.type === 'road' ? doc.roads.find((r) => r.id === selection.id) : undefined
  const river = selection?.type === 'river' ? doc.rivers.find((r) => r.id === selection.id) : undefined
  const area = selection?.type === 'area' ? doc.areas.find((a) => a.id === selection.id) : undefined
  const peak = selection?.type === 'peak'
    ? (doc.world.peaks ?? []).find((p) => p.id === selection.id)
    : undefined
  const leader = selection?.type === 'leader'
    ? doc.leaders.find((l) => l.id === selection.id)
    : undefined

  const lighting = useEditor((s) => s.lighting)
  const setLighting = useEditor((s) => s.setLighting)
  const showLabels = useEditor((s) => s.showLabels)
  const setShowLabels = useEditor((s) => s.setShowLabels)
  const shadowQuality = useEditor((s) => s.shadowQuality)
  const setShadowQuality = useEditor((s) => s.setShadowQuality)
  const season = useEditor((s) => s.season)
  const setSeason = useEditor((s) => s.setSeason)
  const focusOn = useEditor((s) => s.focusOn)
  const setSelection = useEditor((s) => s.setSelection)
  const layers = useEditor((s) => s.layers)
  const toggleLayer = useEditor((s) => s.toggleLayer)

  const underlayInput = useRef<HTMLInputElement>(null)
  const selectedCityIds = useEditor((s) => s.selectedCityIds)

  const totals = useMemo(() => {
    const regionArea = doc.areas.reduce((sum, area) => sum + polygonArea(area.polygon), 0)
    const walk = (points: Vec2[]) => {
      let len = 0
      for (let i = 0; i < points.length - 1; i++) {
        len += Math.hypot(points[i + 1].x - points[i].x, points[i + 1].z - points[i].z)
      }
      return len
    }
    const roadLength = doc.roads.reduce((sum, road) => {
      const ends = roadEndpoints(road, doc.cities)
      return ends ? sum + walk([ends.a, ...road.via, ends.b]) : sum
    }, 0)
    const riverLength = doc.rivers.reduce((sum, river) => sum + walk(river.points), 0)
    return { regionArea, roadLength, riverLength }
  }, [doc])

  const objectRows = useMemo(() => {
    const rows: {
      key: string
      type: NonNullable<Selection>['type']
      id: string
      name: string
      x: number
      z: number
      kind: string
    }[] = []

    doc.cities.forEach((c, i) => {
      rows.push({
        key: `c${c.id}`,
        type: 'city',
        id: c.id,
        name: c.name || `${t('inspector.city.heading')} ${i + 1}`,
        x: c.x,
        z: c.z,
        kind: c.kind,
      })
    })
    doc.roads.forEach((r, i) => {
      const ends = roadEndpoints(r, doc.cities)
      rows.push({
        key: `r${r.id}`,
        type: 'road',
        id: r.id,
        name: `${t('inspector.road.heading')} ${i + 1} · ${t(ROAD_KIND_KEY[r.kind])}`,
        x: ends ? (ends.a.x + ends.b.x) / 2 : 0,
        z: ends ? (ends.a.z + ends.b.z) / 2 : 0,
        kind: 'road',
      })
    })
    doc.rivers.forEach((rv, i) => {
      const center = polygonCentroid(rv.points)
      rows.push({
        key: `v${rv.id}`,
        type: 'river',
        id: rv.id,
        name: rv.name || `${t('inspector.river.heading')} ${i + 1}`,
        x: center.x,
        z: center.z,
        kind: 'river',
      })
    })
    doc.areas.forEach((a) => {
      const center = polygonCentroid(a.polygon)
      rows.push({
        key: `a${a.id}`,
        type: 'area',
        id: a.id,
        name: a.name || areaKindLabel(a.kind),
        x: center.x,
        z: center.z,
        kind: a.kind,
      })
    })
    ;(doc.world.peaks ?? []).forEach((p, i) => {
      rows.push({
        key: `p${p.id}`,
        type: 'peak',
        id: p.id,
        name: p.name || `${t('inspector.peak.heading')} ${i + 1}`,
        x: p.x,
        z: p.z,
        kind: 'peak',
      })
    })
    doc.leaders.forEach((l, i) => {
      rows.push({
        key: `l${l.id}`,
        type: 'leader',
        id: l.id,
        name: l.name || `${t('inspector.leader.heading')} ${i + 1}`,
        x: l.x,
        z: l.z,
        kind: 'leader',
      })
    })
    return rows
  }, [doc, t])

  const [objectFilter, setObjectFilter] = useState('')
  const visibleRows = useMemo(() => {
    const query = objectFilter.trim().toLowerCase()
    if (!query) return objectRows
    return objectRows.filter((row) => row.name.toLowerCase().includes(query))
  }, [objectRows, objectFilter])

  const layerCounts = useMemo(
    () => ({
      cities: doc.cities.length,
      roads: doc.roads.length,
      rivers: doc.rivers.length,
      areas: doc.areas.length,
      vegetation: doc.areas.filter(
        (a) => a.kind === 'forest' || a.kind === 'mountain' || a.kind === 'grass',
      ).length,
      peaks: (doc.world.peaks ?? []).length,
      leaders: doc.leaders.length,
    }),
    [doc],
  )

  return (
    <aside
      className={`${scrollPane} absolute top-3.5 right-3.5 bottom-[58px] z-10 flex w-[296px] flex-col gap-3 overflow-y-auto rounded-[14px] border border-line bg-[linear-gradient(180deg,rgba(41,33,25,0.95),rgba(23,18,14,0.96))] p-4 pt-[18px] shadow-[0_18px_46px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,238,196,0.07)] backdrop-blur-[10px] transition-[transform,opacity] duration-200 max-[1023px]:top-2.5 max-[1023px]:right-2.5 max-[1023px]:bottom-2.5 max-[1023px]:z-40 max-[1023px]:w-[min(86vw,320px)] ${
        inspectorOpen ? '' : 'max-[1023px]:pointer-events-none max-[1023px]:translate-x-[calc(100%+0.75rem)] max-[1023px]:opacity-0'
      }`}
    >
      <button
        className="mb-1 hidden self-end rounded-lg border border-line bg-black/20 px-2.5 py-1 text-[12px] text-text-warm max-[1023px]:inline-flex"
        onClick={() => setInspectorOpen(false)}
      >
        {t('actions.close')}
      </button>

      {!selection && (
        <>
          <h2 className={panelTitle}>{t('inspector.overview')}</h2>
          <TextField
            label={t('fields.name')}
            value={doc.meta.name}
            onCommit={(name) => useEditor.getState().setDocName(name)}
          />
          <div className="grid grid-cols-2 gap-2">
            <NumberField
              label={t('fields.mapSize')}
              value={doc.world.size}
              min={WORLD_MIN_SIZE}
              max={WORLD_MAX_SIZE}
              step={100}
              onCommit={(size) => useEditor.getState().setWorld({ size })}
            />
            <NumberField
              label={t('fields.gridSize')}
              value={doc.world.grid}
              min={GRID_MIN}
              max={GRID_MAX}
              step={10}
              onCommit={(grid) => useEditor.getState().setWorld({ grid })}
            />
          </div>
          <RangeField
            label={t('fields.relief')}
            value={doc.world.relief ?? 0}
            min={0}
            max={RELIEF_MAX}
            step={RELIEF_STEP}
            format={(v) => `${Math.round(v)}`}
            onChange={(relief) => useEditor.getState().setWorld({ relief })}
          />
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <NumberField
                label={t('fields.terrainSeed')}
                value={doc.world.seed ?? 1}
                min={1}
                max={999999}
                step={1}
                onCommit={(seed) => useEditor.getState().setWorld({ seed })}
              />
            </div>
            <button
              className={`${panelButton} disabled:cursor-not-allowed disabled:opacity-40`}
              disabled={!(doc.world.relief ?? 0)}
              title={!(doc.world.relief ?? 0) ? t('fields.seedNeedsRelief') : undefined}
              onClick={() => useEditor.getState().setWorld({ seed: Math.floor(Math.random() * 999999) + 1 })}
            >
              {t('fields.newTerrain')}
            </button>
          </div>
          {!(doc.world.relief ?? 0) && (
            <p className="text-[11px] leading-snug text-gold-bright/80">{t('fields.seedNeedsRelief')}</p>
          )}

          {/* Reference image underlay */}
          <input
            ref={underlayInput}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              const url = await readUnderlayImage(file)
              useEditor.getState().setWorld({
                image: { url, x: 0, z: 0, w: 3000, h: 3000, rot: 0, opacity: 0.6 },
              })
            }}
          />
          {doc.world.image ? (
            <div className="flex flex-col gap-1.5 rounded-[10px] border border-line bg-black/[0.18] p-2.5">
              <div className="flex items-center justify-between">
                <span className={fieldLabel}>{t('fields.underlay')}</span>
                <button
                  className={`${panelButton} !border-danger/30 !text-danger`}
                  onClick={() => useEditor.getState().setWorld({ image: null })}
                >
                  {t('fields.underlayRemove')}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <NumberField
                  label="X"
                  value={doc.world.image.x}
                  min={-8000}
                  max={8000}
                  step={50}
                  onCommit={(x) => useEditor.getState().setWorld({ image: { ...doc.world.image!, x } })}
                />
                <NumberField
                  label="Z"
                  value={doc.world.image.z}
                  min={-8000}
                  max={8000}
                  step={50}
                  onCommit={(z) => useEditor.getState().setWorld({ image: { ...doc.world.image!, z } })}
                />
              </div>
              <RangeField
                label={t('fields.underlayWidth')}
                value={doc.world.image.w}
                min={400}
                max={8000}
                step={100}
                format={(v) => `${Math.round(v)}`}
                onChange={(w) => useEditor.getState().setWorld({ image: { ...doc.world.image!, w } })}
              />
              <RangeField
                label={t('fields.underlayHeight')}
                value={doc.world.image.h}
                min={400}
                max={8000}
                step={100}
                format={(v) => `${Math.round(v)}`}
                onChange={(h) => useEditor.getState().setWorld({ image: { ...doc.world.image!, h } })}
              />
              <RangeField
                label={t('fields.rotate')}
                value={doc.world.image.rot}
                min={0}
                max={360}
                step={5}
                format={(v) => `${Math.round(v)}°`}
                onChange={(rot) => useEditor.getState().setWorld({ image: { ...doc.world.image!, rot } })}
              />
              <RangeField
                label={t('fields.opacity')}
                value={doc.world.image.opacity}
                min={0.05}
                max={1}
                step={0.05}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(opacity) => useEditor.getState().setWorld({ image: { ...doc.world.image!, opacity } })}
              />
            </div>
          ) : (
            <button className={panelButton} onClick={() => underlayInput.current?.click()}>
              {t('fields.underlayImport')}
            </button>
          )}
          <SelectField
            label={t('fields.atmosphere')}
            value={lighting}
            options={LIGHTING_KINDS.map((kind) => ({ value: kind, label: t(LIGHTING_KEY[kind]) }))}
            onChange={(value) => setLighting(value as Lighting)}
          />
          <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-text-warm select-none">
            <input
              type="checkbox"
              className="size-[15px] accent-gold"
              checked={showLabels}
              onChange={(e) => setShowLabels(e.target.checked)}
            />
            <span>{t('fields.showLabels')}</span>
          </label>
          <SelectField
            label={t('fields.shadows')}
            value={shadowQuality}
            options={SHADOW_QUALITIES.map((quality) => ({ value: quality, label: t(SHADOW_QUALITY_KEY[quality]) }))}
            onChange={(value) => setShadowQuality(value as ShadowQuality)}
          />
          <SelectField
            label={t('fields.season')}
            value={season}
            options={SEASON_KINDS.map((kind) => ({ value: kind, label: t(SEASON_KEY[kind]) }))}
            onChange={(value) => setSeason(value as typeof season)}
          />
          <div className="flex gap-2">
            <button className={panelButton} onClick={() => useEditor.getState().autoName()}>
              {t('fields.autoName')}
            </button>
            <button className={panelButton} onClick={() => useEditor.getState().pasteSelection()}>
              {t('actions.paste')}
            </button>
          </div>
          {selectedCityIds.length > 0 && (
            <div className="flex items-center justify-between gap-2 rounded-[10px] border border-gold/35 bg-gold/10 px-2.5 py-2">
              <span className="text-[12.5px] text-gold-bright">
                {t('inspector.multiSelected', { count: selectedCityIds.length })}
              </span>
              <button
                className={`${panelButton} !border-danger/30 !text-danger`}
                onClick={() => useEditor.getState().deleteSelectedCities()}
              >
                {t('inspector.multiDelete')}
              </button>
            </div>
          )}

          <h3 className={sectionTitle}>{t('inspector.layers.title')}</h3>
          <input
            type="text"
            value={objectFilter}
            placeholder={t('inspector.layers.search')}
            aria-label={t('inspector.layers.search')}
            onChange={(e) => setObjectFilter(e.target.value)}
            className="w-full rounded-[10px] border border-line bg-black/25 px-2.5 py-1.5 text-[12.5px] text-text-warm outline-none placeholder:text-muted focus:border-gold/50"
          />
          <div className={`${scrollPane} flex max-h-[240px] shrink-0 flex-col gap-1 overflow-y-auto pr-0.5`}>
            {visibleRows.map((row) => (
              <div
                key={row.key}
                className="group flex shrink-0 items-center gap-1 rounded-lg border border-transparent bg-black/15 pr-1 transition-colors hover:border-line hover:bg-black/30"
              >
                <button
                  className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left text-[12.5px] text-text-warm"
                  onClick={() => {
                    setSelection({ type: row.type, id: row.id })
                    focusOn(row.x, row.z)
                  }}
                >
                  <Circle kind={row.kind} />
                  <span className="truncate">{row.name}</span>
                </button>
                <button
                  className="shrink-0 rounded-md px-1.5 py-1 text-[11px] text-muted opacity-0 transition-opacity hover:bg-danger/15 hover:text-danger focus:opacity-100 group-hover:opacity-100"
                  title={t('inspector.layers.remove')}
                  aria-label={`${t('inspector.layers.remove')} ${row.name}`}
                  onClick={() => {
                    setSelection({ type: row.type, id: row.id })
                    useEditor.getState().deleteSelection()
                  }}
                >
                  ✕
                </button>
              </div>
            ))}
            {visibleRows.length === 0 && (
              <div className={metaLine}>{objectFilter ? t('inspector.layers.empty') : t('inspector.layers.empty')}</div>
            )}
          </div>
          <div className="grid grid-cols-5 gap-2">
            <Stat value={doc.cities.length} label={t('inspector.stats.cities')} />
            <Stat value={doc.roads.length} label={t('inspector.stats.roads')} />
            <Stat value={doc.rivers.length} label={t('inspector.stats.rivers')} />
            <Stat value={doc.areas.length} label={t('inspector.stats.areas')} />
            <Stat value={doc.leaders.length} label={t('inspector.stats.leaders')} />
          </div>
          <div className="grid grid-cols-4 gap-2">
            <Stat value={(doc.world.peaks ?? []).length} label={t('inspector.stats.peaks')} />
            <Stat
              value={compactNumber(totals.regionArea)}
              title={`${Math.round(totals.regionArea).toLocaleString('en-US')}`}
              label={t('inspector.stats.regionArea')}
            />
            <Stat
              value={compactNumber(totals.roadLength)}
              title={`${Math.round(totals.roadLength).toLocaleString('en-US')}`}
              label={t('inspector.stats.roadLength')}
            />
            <Stat
              value={compactNumber(totals.riverLength)}
              title={`${Math.round(totals.riverLength).toLocaleString('en-US')}`}
              label={t('inspector.stats.riverLength')}
            />
          </div>
          <h3 className={sectionTitle}>{t('inspector.visibility.title')}</h3>
          <div className="grid grid-cols-2 gap-1.5">
            {LAYER_KEYS.map((key) => {
              const on = layers[key]
              return (
                <button
                  key={key}
                  onClick={() => toggleLayer(key)}
                  aria-pressed={on}
                  className={`flex items-center justify-between gap-1.5 rounded-[9px] border px-2 py-1.5 text-[12px] transition-colors ${
                    on
                      ? 'border-gold/30 bg-gold/[0.09] text-text-warm hover:bg-gold/15'
                      : 'border-line bg-black/15 text-muted hover:bg-black/25'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span
                      className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${
                        on ? 'bg-gold-bright shadow-[0_0_6px_rgba(255,210,120,0.55)]' : 'bg-muted/40'
                      }`}
                    />
                    <span className="truncate">{t(`inspector.stats.${key}`)}</span>
                  </span>
                  <span className="shrink-0 text-[10.5px] tabular-nums opacity-65">
                    {layerCounts[key]}
                  </span>
                </button>
              )
            })}
          </div>
          <p className="text-[11px] leading-snug text-muted">{t('inspector.visibility.hint')}</p>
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
            <li>{t('inspector.tips.farm')}</li>
            <li>{t('inspector.tips.territory')}</li>
            <li>{t('inspector.tips.terrain')}</li>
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
      {peak && <PeakPanel peak={peak} />}
      {leader && <LeaderPanel leader={leader} />}
    </aside>
  )
}

function Stat({ value, label, title }: { value: number | string; label: string; title?: string }) {
  return (
    <div
      title={title}
      className="flex min-w-0 flex-col items-center gap-0.5 rounded-[10px] border border-line bg-black/[0.22] px-1 py-2.5"
    >
      <b className="max-w-full truncate text-[15px] leading-tight text-gold-bright tabular-nums">{value}</b>
      <span className="text-center text-[11px] leading-tight text-muted">{label}</span>
    </div>
  )
}

/** Compact world-unit totals so they fit the 4-column stat grid (28.6M / 2.3M / 23k). */
function compactNumber(v: number): string {
  if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`
  if (v >= 1e4) return `${Math.round(v / 1e3)}k`
  return `${Math.round(v)}`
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
      <RangeField
        label={t('fields.rotate')}
        value={city.rot ?? 0}
        min={0}
        max={360}
        step={5}
        format={(v) => `${Math.round(v)}°`}
        onChange={(rot) => patchLive(city.id, { rot })}
      />
      <div className={metaLine}>
        X {Math.round(city.x)} · Z {Math.round(city.z)}
      </div>
      <button className={panelButton} onClick={() => useEditor.getState().copySelection()}>
        {t('actions.copy')}
      </button>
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
  const cities = useEditor((s) => s.doc.cities)
  const remove = () => useEditor.getState().deleteSelection()

  const ends = roadEndpoints(road, cities)
  const endpointName = (cityId: string | null, point: { x: number; z: number } | undefined) => {
    if (cityId) return cities.find((c) => c.id === cityId)?.name ?? t('inspector.road.missingCity')
    return point ? t('inspector.road.freePoint') : t('inspector.road.freePoint')
  }

  const addMidpoint = () => {
    if (!ends) return
    const store = useEditor.getState()
    const anchors = [ends.a, ...road.via, ends.b]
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
      <div className={metaLine}>
        {t('inspector.road.ends', {
          from: endpointName(road.a, road.start),
          to: endpointName(road.b, road.end),
        })}
      </div>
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
      <button className={panelButton} onClick={() => useEditor.getState().copySelection()}>
        {t('actions.copy')}
      </button>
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
      <button className={panelButton} onClick={() => useEditor.getState().copySelection()}>
        {t('actions.copy')}
      </button>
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
      {area.kind === 'mountain' && (
        <SelectField
          label={t('fields.variant')}
          value={area.variant ?? 'snow'}
          options={MOUNTAIN_VARIANTS.map((variant) => ({
            value: variant,
            label: t(MOUNTAIN_VARIANT_KEY[variant]),
          }))}
          onChange={(variant) => patch(area.id, { variant: variant as MountainVariant })}
        />
      )}
      <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-text-warm select-none">
        <input
          type="checkbox"
          className="size-[15px] accent-gold"
          checked={area.rounded}
          onChange={(e) => patch(area.id, { rounded: e.target.checked })}
        />
        <span>{t('fields.rounded')}</span>
      </label>
      <div className="flex flex-col gap-1.5">
        <span className={fieldLabel}>{t('fields.shape')}</span>
        <div className="flex gap-1.5">
          <button className={panelButton} onClick={() => useEditor.getState().shapeArea(area.id, 'rect')}>
            {t('fields.shapeRect')}
          </button>
          <button className={panelButton} onClick={() => useEditor.getState().shapeArea(area.id, 'hex')}>
            {t('fields.shapeHex')}
          </button>
          <button className={panelButton} onClick={() => useEditor.getState().shapeArea(area.id, 'circle')}>
            {t('fields.shapeCircle')}
          </button>
        </div>
      </div>
      {area.kind !== 'territory' && (
        <RangeField
          label={t('fields.density')}
          value={area.density}
          min={0}
          max={1}
          step={0.02}
          format={(v) => `${Math.round(v * 100)}%`}
          onChange={(density) => patchLive(area.id, { density })}
        />
      )}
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

function PeakPanel({ peak }: { peak: HeightPoint }) {
  const { t } = useTranslation()
  const patch = useEditor((s) => s.patchPeak)
  const patchLive = useEditor((s) => s.patchPeakLive)
  const remove = () => useEditor.getState().deleteSelection()

  return (
    <>
      <h2 className={panelTitle}>
        <Circle kind="peak" /> {t('inspector.peak.heading')}
      </h2>
      <TextField
        label={t('fields.name')}
        value={peak.name ?? ''}
        onCommit={(name) => patch(peak.id, { name })}
      />
      <RangeField
        label={t('fields.peakHeight')}
        value={peak.height}
        min={PEAK_HEIGHT_MIN}
        max={PEAK_HEIGHT_MAX}
        step={10}
        format={(v) => (v > 0 ? `+${Math.round(v)}` : `${Math.round(v)}`)}
        onChange={(height) => patchLive(peak.id, { height })}
      />
      <RangeField
        label={t('fields.peakRadius')}
        value={peak.radius}
        min={PEAK_RADIUS_MIN}
        max={PEAK_RADIUS_MAX}
        step={50}
        format={(v) => `${Math.round(v)}`}
        onChange={(radius) => patchLive(peak.id, { radius })}
      />
      <div className={metaLine}>
        X {Math.round(peak.x)} · Z {Math.round(peak.z)}
      </div>
      <p className={hintBox}>{t('inspector.peak.hint')}</p>
      <button className={dangerButton} onClick={remove}>
        {t('inspector.peak.remove')}
      </button>
    </>
  )
}

/* ---------- small fields ---------- */

function LeaderPanel({ leader }: { leader: Leader }) {
  const { t } = useTranslation()
  const patch = useEditor((s) => s.patchLeader)
  const patchLive = useEditor((s) => s.patchLeaderLive)
  const remove = () => useEditor.getState().deleteSelection()
  const models = soldierModelCount(leader.soldiers)

  return (
    <>
      <h2 className={panelTitle}>
        <Circle kind="leader" /> {t('inspector.leader.heading')}
      </h2>
      <TextField label={t('fields.name')} value={leader.name} onCommit={(name) => patch(leader.id, { name })} />
      <NumberField
        label={t('fields.soldiers')}
        value={leader.soldiers}
        min={1}
        max={1000000}
        step={100}
        onCommit={(soldiers) => patch(leader.id, { soldiers: Math.round(soldiers) })}
      />
      <div className={metaLine}>
        {t('inspector.leader.soldiers', { count: leader.soldiers.toLocaleString('en-US') })} ·{' '}
        {t('inspector.leader.models', { count: models })}
      </div>
      <ColorField label={t('fields.color')} value={leader.color} onChange={(color) => patchLive(leader.id, { color })} />
      <RangeField
        label={t('fields.rotate')}
        value={leader.rot ?? 0}
        min={0}
        max={360}
        step={5}
        format={(v) => `${Math.round(v)}°`}
        onChange={(rot) => patchLive(leader.id, { rot })}
      />
      <div className={metaLine}>
        X {Math.round(leader.x)} · Z {Math.round(leader.z)}
      </div>
      <button className={panelButton} onClick={() => useEditor.getState().beginMarch(leader.id)}>
        {t('inspector.leader.march')}
      </button>
      <p className={hintBox}>{t('inspector.leader.hint')}</p>
      <button className={panelButton} onClick={() => useEditor.getState().copySelection()}>
        {t('actions.copy')}
      </button>
      <button className={dangerButton} onClick={remove}>
        {t('inspector.leader.remove')}
      </button>
    </>
  )
}

function NumberField({
  label,
  value,
  min,
  max,
  step,
  onCommit,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  onCommit: (v: number) => void
}) {
  const [local, setLocal] = useState(String(value))
  const [synced, setSynced] = useState(value)
  if (synced !== value) {
    setSynced(value)
    setLocal(String(value))
  }
  const commit = () => {
    const parsed = Number(local)
    if (!Number.isFinite(parsed)) {
      setLocal(String(value))
      return
    }
    const next = Math.min(max, Math.max(min, parsed))
    setLocal(String(next))
    if (next !== value) onCommit(next)
  }
  return (
    <label className="flex flex-col gap-1.5">
      <span className={fieldLabel}>{label}</span>
      <input
        type="number"
        className={textInput}
        value={local}
        min={min}
        max={max}
        step={step}
        onChange={(e) => setLocal(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        }}
      />
    </label>
  )
}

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
