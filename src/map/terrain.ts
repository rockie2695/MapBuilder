/** Procedural relief for the optional heightmap terrain (deterministic, no storage). */

export interface ReliefWorld {
  size: number
  relief?: number
  seed?: number
}

function hash(ix: number, iz: number, seed: number): number {
  let h = (ix * 374761393 + iz * 668265263 + seed * 2246822519) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h = h ^ (h >>> 16)
  return (h >>> 0) / 4294967295
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t)
}

/** Value noise in 0..1. */
function noise(x: number, z: number, seed: number): number {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const fx = x - ix
  const fz = z - iz
  const a = hash(ix, iz, seed)
  const b = hash(ix + 1, iz, seed)
  const c = hash(ix, iz + 1, seed)
  const d = hash(ix + 1, iz + 1, seed)
  const u = smooth(fx)
  const v = smooth(fz)
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v
}

/**
 * Terrain height at a world position. Returns 0 when the map has no relief,
 * so flat maps keep their exact previous behaviour.
 */
export function reliefHeight(x: number, z: number, world: ReliefWorld): number {
  const amplitude = world.relief ?? 0
  if (!amplitude) return 0
  const seed = world.seed ?? 1
  const freq = 2.6 / Math.max(1000, world.size)

  let sum = 0
  let total = 0
  let amp = 1
  let f = freq
  for (let octave = 0; octave < 4; octave++) {
    sum += noise(x * f, z * f, seed + octave * 101) * amp
    total += amp
    amp *= 0.5
    f *= 2.07
  }

  const n = Math.pow(sum / total, 1.3) - 0.3
  return Math.max(0, n) * amplitude
}

/** Sampler bound to one document's world settings. */
export function worldHeight(world: ReliefWorld): (x: number, z: number) => number {
  return (x, z) => reliefHeight(x, z, world)
}