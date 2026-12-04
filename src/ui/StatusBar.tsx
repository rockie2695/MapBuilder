import { useTranslation } from 'react-i18next'
import { useEditor } from '../store/editor'
import { statusPill } from './styles'

const STATUS_KEY = {
  select: 'status.select',
  city: 'status.city',
  road: 'status.road',
  river: 'status.river',
  area: 'status.area',
} as const

export function StatusBar() {
  const { t } = useTranslation()
  const tool = useEditor((s) => s.tool)
  const cursor = useEditor((s) => s.cursor)
  const viewDist = useEditor((s) => s.viewDist)
  const cityCount = useEditor((s) => s.doc.cities.length)
  const roadCount = useEditor((s) => s.doc.roads.length)
  const riverCount = useEditor((s) => s.doc.rivers.length)
  const areaCount = useEditor((s) => s.doc.areas.length)
  const draft = useEditor((s) => s.draft)
  const riverDraft = useEditor((s) => s.riverDraft)
  const roadStart = useEditor((s) => s.roadStart)

  const zoom = Math.round((4700 / viewDist) * 100)

  return (
    <footer className="absolute right-[326px] bottom-3.5 left-3.5 z-10 flex items-center gap-3.5 overflow-hidden rounded-[11px] border border-line bg-[rgba(24,19,14,0.82)] px-3.5 py-2 text-xs whitespace-nowrap text-muted backdrop-blur-[8px] max-[1023px]:right-2.5 max-[1023px]:bottom-2.5 max-[1023px]:left-2.5 max-[640px]:gap-2 max-[640px]:px-2.5">
      <span className="overflow-hidden text-ellipsis text-text-warm opacity-85">{t(STATUS_KEY[tool])}</span>

      {draft && <span className={statusPill}>{t('status.draft', { count: draft.length })}</span>}
      {riverDraft && <span className={statusPill}>{t('status.draft', { count: riverDraft.length })}</span>}
      {roadStart && <span className={statusPill}>{t('status.roadStart')}</span>}

      <span className="flex-1" />

      <span className="tracking-[0.5px] tabular-nums max-[640px]:hidden">
        {t('status.counts', {
          cities: cityCount,
          roads: roadCount,
          rivers: riverCount,
          areas: areaCount,
        })}
      </span>
      <span className="tracking-[0.5px] tabular-nums max-[768px]:hidden">
        X {Math.round(cursor.x)} · Z {Math.round(cursor.z)}
      </span>
      <span className="min-w-10 text-right text-gold tabular-nums">{t('status.zoom', { zoom })}</span>
    </footer>
  )
}
