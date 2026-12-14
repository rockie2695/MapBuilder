import { useTranslation } from 'react-i18next'
import { useEditor } from '../store/editor'
import { DEFAULT_VIEW_DIST } from '../map/types'
import { statusPill } from './styles'

const STATUS_KEY = {
  select: 'status.select',
  city: 'status.city',
  road: 'status.road',
  river: 'status.river',
  area: 'status.area',
  terrain: 'status.terrain',
  leader: 'status.leader',
} as const

export function StatusBar() {
  const { t } = useTranslation()
  const tool = useEditor((s) => s.tool)
  const cursor = useEditor((s) => s.cursor)
  const cursorY = useEditor((s) => s.cursorY)
  const viewDist = useEditor((s) => s.viewDist)
  const cityCount = useEditor((s) => s.doc.cities.length)
  const roadCount = useEditor((s) => s.doc.roads.length)
  const riverCount = useEditor((s) => s.doc.rivers.length)
  const areaCount = useEditor((s) => s.doc.areas.length)
  const leaderCount = useEditor((s) => s.doc.leaders.length)
  const draft = useEditor((s) => s.draft)
  const riverDraft = useEditor((s) => s.riverDraft)
  const roadStart = useEditor((s) => s.roadStart)
  const marchLeaderId = useEditor((s) => s.marchLeaderId)

  const zoom = Math.round((DEFAULT_VIEW_DIST / viewDist) * 100)

  return (
    <footer className="absolute right-[326px] bottom-3.5 left-3.5 z-10 flex items-center gap-3.5 overflow-hidden rounded-[11px] border border-line bg-[rgba(24,19,14,0.82)] px-3.5 py-2 text-xs whitespace-nowrap text-muted backdrop-blur-[8px] max-[1023px]:right-2.5 max-[1023px]:bottom-2.5 max-[1023px]:left-2.5 max-[640px]:gap-2 max-[640px]:px-2.5">
      <span className="overflow-hidden text-ellipsis text-text-warm opacity-85">{t(STATUS_KEY[tool])}</span>

      {draft && <span className={statusPill}>{t('status.draft', { count: draft.length })}</span>}
      {riverDraft && <span className={statusPill}>{t('status.draft', { count: riverDraft.length })}</span>}
      {roadStart && <span className={statusPill}>{t('status.roadStart')}</span>}
      {marchLeaderId && <span className={statusPill}>{t('status.marchTarget')}</span>}

      <span className="flex-1" />

      <span className="tracking-[0.5px] tabular-nums max-[640px]:hidden">
        {t('status.counts', {
          cities: cityCount,
          roads: roadCount,
          rivers: riverCount,
          areas: areaCount,
          leaders: leaderCount,
        })}
      </span>
      <span className="tracking-[0.5px] tabular-nums max-[768px]:hidden">
        X {Math.round(cursor.x)} · Z {Math.round(cursor.z)} · {t('status.elevation')} {Math.round(cursorY)}
      </span>
      <div className="flex shrink-0 items-center gap-2">
        <input
          type="range"
          aria-label={t('fields.zoom')}
          className="w-24 accent-gold max-[640px]:w-16"
          min={60}
          max={1600}
          step={10}
          value={zoom}
          onChange={(e) => {
            const pct = Number(e.target.value)
            useEditor.getState().setZoom((DEFAULT_VIEW_DIST * 100) / pct)
          }}
        />
        <span className="min-w-10 text-right text-gold tabular-nums">{t('status.zoom', { zoom })}</span>
      </div>
    </footer>
  )
}
