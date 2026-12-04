export interface Vec2 {
  x: number
  z: number
}

export type CityKind = 'city' | 'town' | 'port' | 'pass'
export type RoadKind = 'land' | 'sea' | 'rail'
export type AreaKind = 'forest' | 'mountain' | 'water' | 'desert' | 'grass' | 'farm' | 'territory'
export type MountainVariant = 'snow' | 'forest' | 'grass' | 'barren'
export type Lighting = 'day' | 'dusk' | 'night'
export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
export type ShadowQuality = 'off' | 'low' | 'high'
export type Tool = 'select' | 'city' | 'road' | 'river' | 'area'

export interface City {
  id: string
  name: string
  x: number
  z: number
  kind: CityKind
  size: number
  color: string
  /** Model yaw in degrees (0–360). Old documents without it default to 0. */
  rot?: number
}

export interface Road {
  id: string
  /** Connected city id, or null when this end is a free-standing point. */
  a: string | null
  /** Connected city id, or null when this end is a free-standing point. */
  b: string | null
  /** Free point used when `a` is null. */
  start?: Vec2
  /** Free point used when `b` is null. */
  end?: Vec2
  via: Vec2[]
  kind: RoadKind
  width: number
  smooth: boolean
}

export interface River {
  id: string
  name: string
  points: Vec2[]
  width: number
  color: string
  opacity: number
  smooth: boolean
}

export interface Area {
  id: string
  name: string
  kind: AreaKind
  polygon: Vec2[]
  holes: Vec2[][]
  density: number
  color: string
  opacity: number
  /** Only meaningful for mountain areas. */
  variant?: MountainVariant
  /** Smooth the rendered outline through the polygon vertices. */
  rounded: boolean
}

export interface UnderlayImage {
  /** Data URL of the reference image. */
  url: string
  x: number
  z: number
  w: number
  h: number
  rot: number
  opacity: number
}

export interface MapDoc {
  version: 1
  meta: { name: string; createdAt: string; updatedAt: string }
  world: {
    size: number
    grid: number
    /** Max hill height in world units; 0 keeps the map flat. */
    relief?: number
    /** Terrain seed used by the procedural relief. */
    seed?: number
    /** Optional reference image laid over the ground. */
    image?: UnderlayImage
  }
  cities: City[]
  roads: Road[]
  rivers: River[]
  areas: Area[]
}

export type Selection = { type: 'city' | 'road' | 'river' | 'area'; id: string } | null

export const CITY_KINDS: CityKind[] = ['city', 'town', 'port', 'pass']

export const CITY_DEFAULT_COLOR: Record<CityKind, string> = {
  city: '#8c4632',
  town: '#6b4a33',
  port: '#3d5a66',
  pass: '#6f6250',
}

export const ROAD_KINDS: RoadKind[] = ['land', 'sea', 'rail']

export const AREA_KINDS: AreaKind[] = ['forest', 'mountain', 'water', 'desert', 'grass', 'farm', 'territory']

export const MOUNTAIN_VARIANTS: MountainVariant[] = ['snow', 'forest', 'grass', 'barren']

export const LIGHTING_KINDS: Lighting[] = ['day', 'dusk', 'night']

export const SEASON_KINDS: Season[] = ['spring', 'summer', 'autumn', 'winter']

export const SHADOW_QUALITIES: ShadowQuality[] = ['off', 'low', 'high']

export const AREA_DEFAULT_COLOR: Record<AreaKind, string> = {
  forest: '#3f6b45',
  mountain: '#8b7a63',
  water: '#4f86a8',
  desert: '#c8a866',
  grass: '#8fa05a',
  farm: '#b99a55',
  territory: '#a4473f',
}

export const AREA_DEFAULT_DENSITY: Record<AreaKind, number> = {
  forest: 0.75,
  mountain: 0.55,
  water: 0.5,
  desert: 0.35,
  grass: 0.9,
  farm: 0.7,
  territory: 0,
}

export const AREA_DEFAULT_OPACITY: Record<AreaKind, number> = {
  forest: 0.72,
  mountain: 0.7,
  water: 0.6,
  desert: 0.55,
  grass: 0.4,
  farm: 0.5,
  territory: 0.18,
}

export const RIVER_DEFAULT_WIDTH = 26
export const RIVER_DEFAULT_COLOR = '#4f86a8'
export const RIVER_DEFAULT_OPACITY = 0.8

export const WORLD_DEFAULT_SIZE = 4000
export const WORLD_DEFAULT_GRID = 100
export const WORLD_MIN_SIZE = 1000
export const WORLD_MAX_SIZE = 12000
export const GRID_MIN = 20
export const GRID_MAX = 400
export const RELIEF_MAX = 600
export const RELIEF_STEP = 20

/** Camera distance limits, shared by the camera rig and the zoom slider. */
export const MIN_VIEW_DIST = 300
export const MAX_VIEW_DIST = 7200
export const DEFAULT_VIEW_DIST = 4700
