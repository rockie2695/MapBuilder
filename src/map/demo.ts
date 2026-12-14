import i18n from '../i18n'
import type { MapDoc } from '../map/types'
import { CITY_DEFAULT_COLOR, WORLD_DEFAULT_GRID, WORLD_DEFAULT_SIZE } from '../map/types'

function now(): string {
  return new Date().toISOString()
}

export function createEmptyDoc(name = i18n.t('defaults.untitled')): MapDoc {
  const t = now()
  return {
    version: 1,
    meta: { name, createdAt: t, updatedAt: t },
    world: {
      size: WORLD_DEFAULT_SIZE,
      grid: WORLD_DEFAULT_GRID,
      relief: 0,
      seed: Math.floor(Math.random() * 100000) + 1,
    },
    cities: [],
    roads: [],
    rivers: [],
    areas: [],
    leaders: [],
  }
}

export function createDemoDoc(): MapDoc {
  const doc = createEmptyDoc('灰烬海岸')
  doc.world.relief = 150
  doc.world.seed = 20261204
  doc.cities = [
    { id: 'c_harbor', name: '白港', x: -1180, z: 760, kind: 'port', size: 1.35, color: CITY_DEFAULT_COLOR.port },
    { id: 'c_forge', name: '铁炉城', x: -180, z: 180, kind: 'city', size: 1.5, color: CITY_DEFAULT_COLOR.city },
    { id: 'c_moon', name: '银月镇', x: 760, z: -260, kind: 'town', size: 1.0, color: CITY_DEFAULT_COLOR.town },
    { id: 'c_cangwu', name: '苍梧', x: -980, z: -560, kind: 'town', size: 1.0, color: '#7a4a3a' },
    { id: 'c_east', name: '东门', x: 1180, z: 640, kind: 'city', size: 1.25, color: '#9a5138' },
    { id: 'c_fog', name: '雾谷', x: 60, z: -980, kind: 'town', size: 0.95, color: '#5f4d3a' },
    { id: 'c_stone', name: '青石镇', x: 420, z: 1020, kind: 'town', size: 0.9, color: '#71523a' },
    { id: 'c_pass', name: '石鸦关', x: -120, z: -980, kind: 'pass', size: 1.15, color: '#6f6250' },
  ]
  doc.roads = [
    { id: 'r_1', a: 'c_harbor', b: 'c_forge', via: [{ x: -720, z: 340 }], kind: 'land', width: 18, smooth: true },
    { id: 'r_2', a: 'c_forge', b: 'c_moon', via: [], kind: 'land', width: 18, smooth: true },
    { id: 'r_3', a: 'c_forge', b: 'c_cangwu', via: [{ x: -620, z: -120 }], kind: 'land', width: 16, smooth: true },
    { id: 'r_4', a: 'c_moon', b: 'c_east', via: [{ x: 1010, z: 140 }], kind: 'land', width: 16, smooth: true },
    { id: 'r_5', a: 'c_cangwu', b: 'c_fog', via: [{ x: -520, z: -860 }], kind: 'land', width: 14, smooth: true },
    { id: 'r_6', a: 'c_fog', b: 'c_moon', via: [{ x: 360, z: -720 }], kind: 'land', width: 14, smooth: true },
    { id: 'r_7', a: 'c_stone', b: 'c_east', via: [{ x: 900, z: 900 }], kind: 'land', width: 14, smooth: true },
    { id: 'r_8', a: 'c_fog', b: 'c_pass', via: [{ x: -30, z: -930 }], kind: 'land', width: 16, smooth: true },
  ]
  doc.rivers = [
    {
      id: 'rv_1',
      name: '银流河',
      points: [
        { x: 1250, z: -420 },
        { x: 1040, z: -230 },
        { x: 820, z: -30 },
        { x: 640, z: 240 },
        { x: 470, z: 540 },
        { x: 380, z: 820 },
      ],
      width: 30,
      color: '#4f86a8',
      opacity: 0.82,
      smooth: true,
    },
    {
      id: 'rv_2',
      name: '灰水河',
      points: [
        { x: -900, z: -280 },
        { x: -720, z: 20 },
        { x: -540, z: 300 },
        { x: -640, z: 560 },
        { x: -880, z: 860 },
        { x: -1000, z: 1180 },
      ],
      width: 24,
      color: '#4f86a8',
      opacity: 0.78,
      smooth: true,
    },
  ]
  doc.areas = [
    {
      id: 'a_forest',
      name: '黑松林',
      kind: 'forest',
      polygon: [
        { x: -1250, z: -300 },
        { x: -900, z: -380 },
        { x: -520, z: -300 },
        { x: -420, z: -620 },
        { x: -620, z: -980 },
        { x: -1050, z: -1060 },
        { x: -1350, z: -820 },
        { x: -1420, z: -520 },
      ],
      holes: [],
      density: 0.8,
      color: '#3f6b45',
      opacity: 0.72,
      rounded: false,
    },
    {
      id: 'a_mountain',
      name: '霜脊山脉',
      kind: 'mountain',
      polygon: [
        { x: 900, z: -500 },
        { x: 1250, z: -560 },
        { x: 1600, z: -420 },
        { x: 1700, z: -760 },
        { x: 1500, z: -1180 },
        { x: 1150, z: -1250 },
        { x: 880, z: -980 },
      ],
      holes: [],
      density: 0.62,
      color: '#8b7a63',
      opacity: 0.7,
      variant: 'snow',
      rounded: false,
    },
    {
      id: 'a_lake',
      name: '镜湖',
      kind: 'water',
      polygon: [
        { x: 120, z: 780 },
        { x: 320, z: 700 },
        { x: 430, z: 860 },
        { x: 330, z: 1010 },
        { x: 140, z: 980 },
      ],
      holes: [],
      density: 0.5,
      color: '#4f86a8',
      opacity: 0.6,
      rounded: true,
    },
    {
      id: 'a_desert',
      name: '枯沙地',
      kind: 'desert',
      polygon: [
        { x: 1250, z: 1050 },
        { x: 1650, z: 980 },
        { x: 1800, z: 1260 },
        { x: 1450, z: 1400 },
        { x: 1200, z: 1250 },
      ],
      holes: [],
      density: 0.35,
      color: '#c8a866',
      opacity: 0.55,
      rounded: false,
    },
    {
      id: 'a_grass',
      name: '青草平原',
      kind: 'grass',
      polygon: [
        { x: -760, z: 280 },
        { x: -320, z: 220 },
        { x: 60, z: 360 },
        { x: 40, z: 700 },
        { x: -260, z: 820 },
        { x: -760, z: 680 },
      ],
      holes: [],
      density: 0.9,
      color: '#8fa05a',
      opacity: 0.4,
      rounded: true,
    },
    {
      id: 'a_farm',
      name: '金穗平原',
      kind: 'farm',
      polygon: [
        { x: -820, z: 920 },
        { x: -400, z: 800 },
        { x: -360, z: 1200 },
        { x: -760, z: 1300 },
        { x: -880, z: 1150 },
      ],
      holes: [],
      density: 0.7,
      color: '#b99a55',
      opacity: 0.5,
      rounded: true,
    },
    {
      id: 'a_realm',
      name: '灰烬王国',
      kind: 'territory',
      polygon: [
        { x: -1750, z: -1550 },
        { x: 1900, z: -1650 },
        { x: 1950, z: 1150 },
        { x: -1700, z: 1450 },
        { x: -1900, z: 250 },
      ],
      holes: [],
      density: 0,
      color: '#a4473f',
      opacity: 0.16,
      rounded: true,
    },
  ]
  return doc
}
