import i18n from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'
import type { AreaKind, CityKind, MountainVariant, RoadKind, Tool } from '../map/types'
import { en, sc, tc } from './resources'

export type Language = 'sc' | 'tc' | 'en'

export const LANGUAGES: { code: Language; label: string }[] = [
  { code: 'sc', label: '简' },
  { code: 'tc', label: '繁' },
  { code: 'en', label: 'EN' },
]

export const LANG_TAG: Record<Language, string> = {
  sc: 'zh-CN',
  tc: 'zh-TW',
  en: 'en',
}

/** Map full locale names (zh-TW, en-US, …) and our own codes onto the supported languages. */
function normalize(lng: string): Language {
  const value = lng.toLowerCase()
  if (value === 'en' || value.startsWith('en')) return 'en'
  if (
    value === 'tc' ||
    value.includes('hant') ||
    value.includes('tw') ||
    value.includes('hk') ||
    value.includes('mo')
  ) {
    return 'tc'
  }
  if (value === 'sc' || value.startsWith('zh')) return 'sc'
  return 'sc'
}

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      sc: { translation: sc },
      tc: { translation: tc },
      en: { translation: en },
    },
    supportedLngs: ['sc', 'tc', 'en'],
    fallbackLng: 'sc',
    load: 'currentOnly',
    interpolation: { escapeValue: false },
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
      lookupLocalStorage: 'mapbuilder.lang',
      convertDetectedLanguage: (lng) => normalize(lng),
    },
  })

export function isLanguage(value: string | undefined): value is Language {
  return value === 'sc' || value === 'tc' || value === 'en'
}

export const TOOL_KEY = {
  select: 'tools.select',
  city: 'tools.city',
  road: 'tools.road',
  river: 'tools.river',
  area: 'tools.area',
  terrain: 'tools.terrain',
  leader: 'tools.leader',
} as const

export const CITY_KIND_KEY = {
  city: 'cityKind.city',
  town: 'cityKind.town',
  county: 'cityKind.county',
  port: 'cityKind.port',
  pass: 'cityKind.pass',
} as const

export const ROAD_KIND_KEY = {
  land: 'roadKind.land',
  sea: 'roadKind.sea',
  rail: 'roadKind.rail',
} as const

export const AREA_KIND_KEY = {
  forest: 'areaKind.forest',
  mountain: 'areaKind.mountain',
  water: 'areaKind.water',
  desert: 'areaKind.desert',
  grass: 'areaKind.grass',
  farm: 'areaKind.farm',
  territory: 'areaKind.territory',
} as const

export const MOUNTAIN_VARIANT_KEY = {
  snow: 'mountainVariant.snow',
  forest: 'mountainVariant.forest',
  grass: 'mountainVariant.grass',
  barren: 'mountainVariant.barren',
} as const

export const LIGHTING_KEY = {
  day: 'lighting.day',
  dusk: 'lighting.dusk',
  night: 'lighting.night',
} as const

export const SHADOW_QUALITY_KEY = {
  off: 'shadowQuality.off',
  low: 'shadowQuality.low',
  high: 'shadowQuality.high',
} as const

export const SEASON_KEY = {
  spring: 'season.spring',
  summer: 'season.summer',
  autumn: 'season.autumn',
  winter: 'season.winter',
} as const

export function toolLabel(tool: Tool): string {
  return i18n.t(TOOL_KEY[tool])
}

export function cityKindLabel(kind: CityKind): string {
  return i18n.t(CITY_KIND_KEY[kind])
}

export function roadKindLabel(kind: RoadKind): string {
  return i18n.t(ROAD_KIND_KEY[kind])
}

export function areaKindLabel(kind: AreaKind): string {
  return i18n.t(AREA_KIND_KEY[kind])
}

export function mountainVariantLabel(variant: MountainVariant): string {
  return i18n.t(MOUNTAIN_VARIANT_KEY[variant])
}

export default i18n
