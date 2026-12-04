import type { Lighting } from '../map/types'

export interface LightingPreset {
  sky: string
  fog: string
  fogDensity: number
  ambient: number
  ambientColor: string
  hemi: number
  hemiSky: string
  hemiGround: string
  sun: number
  sunColor: string
  sunPosition: [number, number, number]
  fill: number
  fillColor: string
}

/** Three atmosphere presets: warm noon, red dusk and moonlit night. */
export const LIGHTING: Record<Lighting, LightingPreset> = {
  day: {
    sky: '#1c1814',
    fog: '#1c1814',
    fogDensity: 0.00011,
    ambient: 1.2,
    ambientColor: '#ffe9c7',
    hemi: 0.6,
    hemiSky: '#ffeccd',
    hemiGround: '#3a2f22',
    sun: 2.3,
    sunColor: '#ffd9a3',
    sunPosition: [-1600, 2600, 1500],
    fill: 0.55,
    fillColor: '#a9cbe8',
  },
  dusk: {
    sky: '#2b1c1c',
    fog: '#2b1c1c',
    fogDensity: 0.00016,
    ambient: 0.5,
    ambientColor: '#ffb487',
    hemi: 0.4,
    hemiSky: '#ff9e6b',
    hemiGround: '#2b2028',
    sun: 1.5,
    sunColor: '#ff8b4a',
    sunPosition: [2000, 1200, 1800],
    fill: 0.7,
    fillColor: '#6f8fc4',
  },
  night: {
    sky: '#0e1220',
    fog: '#0e1220',
    fogDensity: 0.00024,
    ambient: 0.3,
    ambientColor: '#9fb6e8',
    hemi: 0.22,
    hemiSky: '#5f7ab8',
    hemiGround: '#0d0f16',
    sun: 0.75,
    sunColor: '#b8c9ec',
    sunPosition: [-1200, 3000, -1800],
    fill: 0.35,
    fillColor: '#7f96c8',
  },
}