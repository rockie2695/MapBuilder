export interface Vec2 {
  x: number
  z: number
}

/**
 * `county` is the lightweight commandery-seat marker used by dense historical
 * maps (a walled square with a couple of houses instead of a full settlement).
 */
export type CityKind = 'city' | 'town' | 'county' | 'port' | 'pass'
export type RoadKind = 'land' | 'sea' | 'rail'
export type AreaKind = 'forest' | 'mountain' | 'water' | 'desert' | 'grass' | 'farm' | 'territory'
export type MountainVariant = 'snow' | 'forest' | 'grass' | 'barren'
export type Lighting = 'day' | 'dusk' | 'night'
export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
export type ShadowQuality = 'off' | 'low' | 'high'
export type Tool = 'select' | 'city' | 'road' | 'river' | 'area' | 'terrain' | 'leader'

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

/**
 * A commander with a bodyguard block. `soldiers` is the true headcount shown on
 * the banner and in the inspector; the scene draws a capped, compressed number
 * of low-poly figures so huge armies stay cheap.
 */
export interface Leader {
  id: string
  name: string
  x: number
  z: number
  soldiers: number
  color: string
  /** Facing in degrees (0–360); defaults to 0 for older data. */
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

/**
 * User-placed terrain height control point. Positive `height` raises a hill,
 * negative carves a basin; the influence fades to zero at `radius`.
 */
export interface HeightPoint {
  id: string
  name?: string
  x: number
  z: number
  /** World units; may be negative for basins. */
  height: number
  /** Falloff radius in world units. */
  radius: number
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
    /** Custom terrain control points (peaks and basins). */
    peaks?: HeightPoint[]
  }
  cities: City[]
  roads: Road[]
  rivers: River[]
  areas: Area[]
  leaders: Leader[]
}

export type Selection = { type: 'city' | 'road' | 'river' | 'area' | 'peak' | 'leader'; id: string } | null

export const CITY_KINDS: CityKind[] = ['city', 'town', 'county', 'port', 'pass']

/**
 * World-unit multiplier applied on top of a city's `size`. Shared by the models,
 * the pick rings and the label heights so a settlement and its text always agree.
 */
export const CITY_SCALE = 1.3

export const CITY_DEFAULT_COLOR: Record<CityKind, string> = {
  city: '#8c4632',
  town: '#6b4a33',
  county: '#7a6a50',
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

/** Army defaults. */
export const LEADER_DEFAULT_COLOR = '#a4473f'
export const LEADER_DEFAULT_SOLDIERS = 100
export const LEADER_SOLDIERS_MAX = 1000000

/**
 * How many soldier models an army of `soldiers` draws. Grows with the square
 * root so thousands still read as a bigger block, then caps out for performance.
 */
export function soldierModelCount(soldiers: number): number {
  const headcount = Number.isFinite(soldiers) ? Math.max(1, soldiers) : 1
  return Math.max(4, Math.min(140, Math.round(4 + Math.sqrt(headcount) * 1.2)))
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

/** Height-point limits (world units / falloff radius). */
export const PEAK_HEIGHT_MAX = 900
export const PEAK_HEIGHT_MIN = -300
export const PEAK_RADIUS_MAX = 3000
export const PEAK_RADIUS_MIN = 150
export const PEAK_HEIGHT_DEFAULT = 260
export const PEAK_RADIUS_DEFAULT = 900

/** Camera distance limits, shared by the camera rig and the zoom slider. */
export const MIN_VIEW_DIST = 300
export const MAX_VIEW_DIST = 7200
export const DEFAULT_VIEW_DIST = 4700
