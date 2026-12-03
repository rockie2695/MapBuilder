export interface Vec2 {
  x: number
  z: number
}

export type CityKind = 'city' | 'town' | 'port'
export type RoadKind = 'land' | 'sea' | 'rail'
export type AreaKind = 'forest' | 'mountain' | 'water' | 'desert' | 'grass'
export type Tool = 'select' | 'city' | 'road' | 'river' | 'area'

export interface City {
  id: string
  name: string
  x: number
  z: number
  kind: CityKind
  size: number
  color: string
}

export interface Road {
  id: string
  a: string
  b: string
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
}

export interface MapDoc {
  version: 1
  meta: { name: string; createdAt: string; updatedAt: string }
  world: { size: number }
  cities: City[]
  roads: Road[]
  rivers: River[]
  areas: Area[]
}

export type Selection = { type: 'city' | 'road' | 'river' | 'area'; id: string } | null

export const CITY_KINDS: CityKind[] = ['city', 'town', 'port']

export const ROAD_KINDS: RoadKind[] = ['land', 'sea', 'rail']

export const AREA_KINDS: AreaKind[] = ['forest', 'mountain', 'water', 'desert', 'grass']

export const AREA_DEFAULT_COLOR: Record<AreaKind, string> = {
  forest: '#3f6b45',
  mountain: '#8b7a63',
  water: '#4f86a8',
  desert: '#c8a866',
  grass: '#8fa05a',
}

export const AREA_DEFAULT_DENSITY: Record<AreaKind, number> = {
  forest: 0.75,
  mountain: 0.55,
  water: 0.5,
  desert: 0.35,
  grass: 0.9,
}

export const AREA_DEFAULT_OPACITY: Record<AreaKind, number> = {
  forest: 0.72,
  mountain: 0.7,
  water: 0.6,
  desert: 0.55,
  grass: 0.4,
}

export const RIVER_DEFAULT_WIDTH = 26
export const RIVER_DEFAULT_COLOR = '#4f86a8'
export const RIVER_DEFAULT_OPACITY = 0.8
