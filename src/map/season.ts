import type { Season } from './types'

export interface SeasonTint {
  /** Hue shift in HSL turns applied to vegetation. */
  hue: number
  /** Saturation multiplier. */
  sat: number
  /** Lightness offset. */
  light: number
  /** Ground tint colors (valley / slope / peak). */
  ground: [string, string, string]
}

/** Subtle seasonal recolouring for vegetation and ground. */
export const SEASON_TINT: Record<Season, SeasonTint> = {
  spring: {
    hue: 0.012,
    sat: 0.92,
    light: 0.02,
    ground: ['#a5906a', '#c9b48a', '#9c8464'],
  },
  summer: {
    hue: 0,
    sat: 1,
    light: 0,
    ground: ['#a9906a', '#cbb287', '#9c8464'],
  },
  autumn: {
    hue: -0.055,
    sat: 0.88,
    light: 0.035,
    ground: ['#ab8f60', '#c9a76a', '#96784f'],
  },
  winter: {
    hue: -0.02,
    sat: 0.4,
    light: 0.16,
    ground: ['#c4b8a4', '#d8cdb8', '#b0a693'],
  },
}