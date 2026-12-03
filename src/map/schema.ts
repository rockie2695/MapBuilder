import { z } from 'zod'
import i18n from '../i18n'
import type { MapDoc } from './types'

const vec2 = z.object({
  x: z.number().finite(),
  z: z.number().finite(),
})

const citySchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  x: z.number().finite(),
  z: z.number().finite(),
  kind: z.enum(['city', 'town', 'port']),
  size: z.number().min(0.2).max(4),
  color: z.string(),
})

const roadSchema = z.object({
  id: z.string().min(1),
  a: z.string().min(1),
  b: z.string().min(1),
  via: z.array(vec2),
  kind: z.enum(['land', 'sea', 'rail']),
  width: z.number().min(1).max(200),
  smooth: z.boolean(),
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
  kind: z.enum(['forest', 'mountain', 'water', 'desert', 'grass']),
  polygon: z.array(vec2).min(3),
  holes: z.array(z.array(vec2)).default([]),
  density: z.number().min(0).max(1),
  color: z.string(),
  opacity: z.number().min(0.05).max(1),
})

export const mapDocSchema = z.object({
  version: z.literal(1),
  meta: z.object({
    name: z.string(),
    createdAt: z.string(),
    updatedAt: z.string(),
  }),
  world: z.object({ size: z.number().positive() }),
  cities: z.array(citySchema),
  roads: z.array(roadSchema),
  rivers: z.array(riverSchema).default([]),
  areas: z.array(areaSchema),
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
    if (!cityIds.has(road.a) || !cityIds.has(road.b)) {
      throw new Error(i18n.t('errors.missingCity', { id: road.id }))
    }
  }
  return doc
}
