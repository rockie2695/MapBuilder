import i18n from '../i18n'
import type { MapDoc, Vec2 } from './types'
import { CITY_DEFAULT_COLOR, WORLD_DEFAULT_GRID, WORLD_DEFAULT_SIZE } from './types'
import { createEmptyDoc } from './demo'
import { threeKingdoms } from './threeKingdoms'

function now(): string {
  return new Date().toISOString()
}

function poly(points: [number, number][]): Vec2[] {
  return points.map(([x, z]) => ({ x, z }))
}

export type TemplateId = 'blank' | 'continent' | 'archipelago' | 'desert' | 'highland' | 'threeKingdoms'

export interface MapTemplate {
  id: TemplateId
  name: string
  build: () => MapDoc
}

/** 大陆雏形：三城两河一湖，森林与山脉各一片。 */
function continent(): MapDoc {
  const doc = createEmptyDoc('灰烬海岸')
  doc.world.relief = 140
  doc.world.seed = 424242
  doc.cities = [
    { id: 'c_harbor', name: '白港', x: -1180, z: 760, kind: 'port', size: 1.3, color: CITY_DEFAULT_COLOR.port, rot: 0 },
    { id: 'c_forge', name: '铁炉城', x: -180, z: 180, kind: 'city', size: 1.4, color: CITY_DEFAULT_COLOR.city, rot: 0 },
    { id: 'c_moon', name: '银月镇', x: 760, z: -260, kind: 'town', size: 1, color: CITY_DEFAULT_COLOR.town, rot: 0 },
  ]
  doc.roads = [
    { id: 'r_1', a: 'c_harbor', b: 'c_forge', via: [], kind: 'land', width: 18, smooth: true },
    { id: 'r_2', a: 'c_forge', b: 'c_moon', via: [], kind: 'land', width: 18, smooth: true },
    { id: 'r_3', a: 'c_harbor', b: null, start: { x: -1180, z: 760 }, end: { x: -1500, z: 300 }, via: [], kind: 'sea', width: 22, smooth: true },
  ]
  doc.rivers = [
    {
      id: 'rv_1',
      name: '银流河',
      points: poly([[400, -600], [300, -200], [200, 200], [120, 700]]),
      width: 30,
      color: '#4f86a8',
      opacity: 0.8,
      smooth: true,
    },
  ]
  doc.areas = [
    {
      id: 'a_lake',
      name: '镜湖',
      kind: 'water',
      polygon: poly([[900, 900], [1200, 860], [1280, 1120], [1050, 1300], [850, 1150]]),
      holes: [],
      density: 0.5,
      color: '#4f86a8',
      opacity: 0.6,
      rounded: true,
    },
    {
      id: 'a_forest',
      name: '黑松林',
      kind: 'forest',
      polygon: poly([[-1500, -700], [-900, -800], [-700, -1100], [-1000, -1500], [-1450, -1250]]),
      holes: [],
      density: 0.8,
      color: '#3f6b45',
      opacity: 0.72,
      rounded: true,
    },
    {
      id: 'a_mountain',
      name: '霜脊山脉',
      kind: 'mountain',
      polygon: poly([[300, -1500], [900, -1600], [1500, -1200], [1100, -1750], [500, -1800]]),
      holes: [],
      density: 0.6,
      color: '#8b7a63',
      opacity: 0.7,
      variant: 'snow',
      rounded: false,
    },
  ]
  return doc
}

/** 群岛：若干小湖与港口，航路相连。 */
function archipelago(): MapDoc {
  const doc = createEmptyDoc('碎星群岛')
  doc.world.relief = 90
  doc.world.seed = 777001
  doc.cities = [
    { id: 'c_p1', name: '东礁港', x: 700, z: -500, kind: 'port', size: 1.1, color: CITY_DEFAULT_COLOR.port, rot: 0 },
    { id: 'c_p2', name: '南湾镇', x: 200, z: 900, kind: 'town', size: 1, color: CITY_DEFAULT_COLOR.town, rot: 0 },
    { id: 'c_p3', name: '北哨', x: -900, z: -900, kind: 'town', size: 0.9, color: '#5f4d3a', rot: 0 },
  ]
  doc.roads = [
    { id: 'r_1', a: 'c_p1', b: 'c_p2', via: [{ x: 600, z: 300 }], kind: 'sea', width: 22, smooth: true },
    { id: 'r_2', a: 'c_p1', b: 'c_p3', via: [{ x: -200, z: -700 }], kind: 'sea', width: 22, smooth: true },
    { id: 'r_3', a: 'c_p2', b: 'c_p3', via: [{ x: -400, z: 0 }], kind: 'sea', width: 20, smooth: true },
  ]
  doc.rivers = []
  doc.areas = [
    {
      id: 'a_w1',
      name: '内海',
      kind: 'water',
      polygon: poly([[-500, -200], [300, -300], [400, 300], [-300, 400]]),
      holes: [],
      density: 0.5,
      color: '#4f86a8',
      opacity: 0.6,
      rounded: true,
    },
    {
      id: 'a_w2',
      name: '南湖',
      kind: 'water',
      polygon: poly([[700, 1100], [1100, 1050], [1150, 1400], [750, 1350]]),
      holes: [],
      density: 0.5,
      color: '#4f86a8',
      opacity: 0.6,
      rounded: true,
    },
    {
      id: 'a_f1',
      name: '椰林',
      kind: 'forest',
      polygon: poly([[900, -1000], [1200, -1050], [1250, -800], [950, -750]]),
      holes: [],
      density: 0.7,
      color: '#3f6b45',
      opacity: 0.7,
      rounded: true,
    },
    {
      id: 'a_g1',
      name: '草滩',
      kind: 'grass',
      polygon: poly([[-1200, 500], [-800, 450], [-750, 800], [-1150, 850]]),
      holes: [],
      density: 0.9,
      color: '#8fa05a',
      opacity: 0.4,
      rounded: true,
    },
  ]
  return doc
}

/** 沙漠前哨：荒漠、绿洲与一座关隘。 */
function desert(): MapDoc {
  const doc = createEmptyDoc('金砂边境')
  doc.world.relief = 60
  doc.world.seed = 909090
  doc.cities = [
    { id: 'c_d1', name: '绿洲镇', x: -400, z: 300, kind: 'town', size: 1, color: '#6b4a33', rot: 0 },
    { id: 'c_d2', name: '风陵关', x: 900, z: -200, kind: 'pass', size: 1.2, color: '#6f6250', rot: 90 },
    { id: 'c_d3', name: '商队驿', x: 200, z: -1100, kind: 'city', size: 1.1, color: '#8c4632', rot: 0 },
  ]
  doc.roads = [
    { id: 'r_1', a: 'c_d1', b: 'c_d2', via: [{ x: 300, z: 80 }], kind: 'land', width: 18, smooth: true },
    { id: 'r_2', a: 'c_d3', b: 'c_d2', via: [{ x: 600, z: -700 }], kind: 'land', width: 16, smooth: true },
    { id: 'r_3', a: 'c_d3', b: 'c_d1', via: [{ x: -100, z: -400 }], kind: 'land', width: 16, smooth: true },
  ]
  doc.rivers = []
  doc.areas = [
    {
      id: 'a_oasis',
      name: '月牙绿洲',
      kind: 'water',
      polygon: poly([[-550, 250], [-300, 220], [-250, 400], [-500, 430]]),
      holes: [],
      density: 0.5,
      color: '#4f86a8',
      opacity: 0.6,
      rounded: true,
    },
    {
      id: 'a_desert',
      name: '流金漠',
      kind: 'desert',
      polygon: poly([[-1500, -600], [1600, -700], [1700, 900], [-1600, 1000]]),
      holes: [],
      density: 0.35,
      color: '#c8a866',
      opacity: 0.5,
      rounded: false,
    },
    {
      id: 'a_farm',
      name: '枣园',
      kind: 'farm',
      polygon: poly([[-700, 600], [-350, 560], [-320, 900], [-680, 950]]),
      holes: [],
      density: 0.7,
      color: '#b99a55',
      opacity: 0.5,
      rounded: true,
    },
  ]
  return doc
}

/** 高地关卡：山谷、关隘与要塞。 */
function highland(): MapDoc {
  const doc = createEmptyDoc('风啸高地')
  doc.world.relief = 380
  doc.world.seed = 515051
  doc.cities = [
    { id: 'c_h1', name: '断云关', x: -200, z: 0, kind: 'pass', size: 1.4, color: '#6f6250', rot: 90 },
    { id: 'c_h2', name: '北屯', x: -1100, z: -700, kind: 'city', size: 1.2, color: '#8c4632', rot: 0 },
    { id: 'c_h3', name: '南港', x: 500, z: 1100, kind: 'port', size: 1.1, color: '#3d5a66', rot: 0 },
  ]
  doc.roads = [
    { id: 'r_1', a: 'c_h2', b: 'c_h1', via: [{ x: -700, z: -400 }], kind: 'land', width: 20, smooth: true },
    { id: 'r_2', a: 'c_h1', b: 'c_h3', via: [{ x: 200, z: 600 }], kind: 'land', width: 20, smooth: true },
  ]
  doc.rivers = [
    {
      id: 'rv_1',
      name: '寒水河',
      points: poly([[1200, -800], [1000, -200], [900, 500], [700, 1200]]),
      width: 26,
      color: '#4f86a8',
      opacity: 0.78,
      smooth: true,
    },
  ]
  doc.areas = [
    {
      id: 'a_peak',
      name: '龙脊山脉',
      kind: 'mountain',
      polygon: poly([[300, -1600], [1500, -1700], [1900, -900], [900, -600]]),
      holes: [],
      density: 0.65,
      color: '#8b7a63',
      opacity: 0.7,
      variant: 'snow',
      rounded: false,
    },
    {
      id: 'a_peak2',
      name: '森林山',
      kind: 'mountain',
      polygon: poly([[-1600, 300], [-900, 250], [-700, 1100], [-1500, 1200]]),
      holes: [],
      density: 0.6,
      color: '#8b7a63',
      opacity: 0.7,
      variant: 'forest',
      rounded: true,
    },
    {
      id: 'a_plain',
      name: '风原',
      kind: 'grass',
      polygon: poly([[-400, 400], [700, 380], [750, 1000], [-380, 1050]]),
      holes: [],
      density: 0.9,
      color: '#8fa05a',
      opacity: 0.4,
      rounded: true,
    },
  ]
  return doc
}

const BUILDERS: Record<TemplateId, () => MapDoc> = {
  blank: () => createEmptyDoc(),
  continent,
  archipelago,
  desert,
  highland,
  threeKingdoms,
}

export const TEMPLATE_IDS: TemplateId[] = [
  'blank',
  'continent',
  'archipelago',
  'desert',
  'highland',
  'threeKingdoms',
]

export function buildTemplate(id: TemplateId): MapDoc {
  const doc = BUILDERS[id]()
  doc.meta.name = i18n.t(`templates.${id}.name`)
  doc.meta.createdAt = now()
  doc.meta.updatedAt = doc.meta.createdAt
  return doc
}

export { WORLD_DEFAULT_GRID, WORLD_DEFAULT_SIZE }