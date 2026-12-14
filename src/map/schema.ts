import { z } from 'zod'
import i18n from '../i18n'
import type { MapDoc } from './types'
import { WORLD_DEFAULT_GRID } from './types'

const vec2 = z.object({
  x: z.number().finite(),
  z: z.number().finite(),
})

const citySchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  x: z.number().finite(),
  z: z.number().finite(),
  kind: z.enum(['city', 'town', 'county', 'port', 'pass']),
  size: z.number().min(0.2).max(4),
  color: z.string(),
  rot: z.number().finite().min(0).max(360).default(0),
})

const roadSchema = z
  .object({
    id: z.string().min(1),
    a: z.string().min(1).nullable().default(null),
    b: z.string().min(1).nullable().default(null),
    start: vec2.optional(),
    end: vec2.optional(),
    via: z.array(vec2),
    kind: z.enum(['land', 'sea', 'rail']),
    width: z.number().min(1).max(200),
    smooth: z.boolean(),
  })
  .superRefine((road, ctx) => {
    if (!road.a && !road.start) {
      ctx.addIssue({ code: 'custom', path: ['start'], message: 'A free start point is required when the road has no start city.' })
    }
    if (!road.b && !road.end) {
      ctx.addIssue({ code: 'custom', path: ['end'], message: 'A free end point is required when the road has no end city.' })
    }
  })

const riverSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  points: z.array(vec2).min(2),
  width: z.number().min(1).max(200),
  color: z.string(),
  opacity: z.number().min(0.05).max(1),
  smooth: z.boolean(),
})

const areaSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  kind: z.enum(['forest', 'mountain', 'water', 'desert', 'grass', 'farm', 'territory']),
  polygon: z.array(vec2).min(3),
  holes: z.array(z.array(vec2)).default([]),
  density: z.number().min(0).max(1),
  color: z.string(),
  opacity: z.number().min(0.05).max(1),
  variant: z.enum(['snow', 'forest', 'grass', 'barren']).optional(),
  rounded: z.boolean().default(false),
})

const underlaySchema = z.object({
  url: z.string(),
  x: z.number().finite(),
  z: z.number().finite(),
  w: z.number().positive(),
  h: z.number().positive(),
  rot: z.number().finite().default(0),
  opacity: z.number().min(0.05).max(1).default(0.6),
})

const peakSchema = z.object({
  id: z.string().min(1),
  name: z.string().optional(),
  x: z.number().finite(),
  z: z.number().finite(),
  height: z.number().finite(),
  radius: z.number().positive(),
})

const leaderSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  x: z.number().finite(),
  z: z.number().finite(),
  soldiers: z.number().int().min(1).max(1000000),
  color: z.string(),
  rot: z.number().finite().min(0).max(360).default(0),
})

export const mapDocSchema = z.object({
  version: z.literal(1),
  meta: z.object({
    name: z.string(),
    createdAt: z.string(),
    updatedAt: z.string(),
  }),
  world: z.object({
    size: z.number().positive(),
    grid: z.number().positive().default(WORLD_DEFAULT_GRID),
    relief: z.number().min(0).max(1200).default(0),
    seed: z.number().finite().default(1),
    image: underlaySchema.optional(),
    peaks: z.array(peakSchema).default([]),
  }),
  cities: z.array(citySchema),
  roads: z.array(roadSchema),
  rivers: z.array(riverSchema).default([]),
  areas: z.array(areaSchema),
  leaders: z.array(leaderSchema).default([]),
})

export function parseMapDoc(input: unknown): MapDoc {
  const result = mapDocSchema.safeParse(input)
  if (!result.success) {
    const issue = result.error.issues[0]
    const path = issue.path.length
      ? issue.path.join('.')
      : i18n.t('errors.root')
    throw new Error(i18n.t('errors.schema', { path, message: issue.message }))
  }

  const doc = result.data as MapDoc
  const cityIds = new Set(doc.cities.map((c) => c.id))
  for (const road of doc.roads) {
    if (road.a && !cityIds.has(road.a)) {
      throw new Error(i18n.t('errors.missingCity', { id: road.id }))
    }
    if (road.b && !cityIds.has(road.b)) {
      throw new Error(i18n.t('errors.missingCity', { id: road.id }))
    }
  }
  return doc
}
