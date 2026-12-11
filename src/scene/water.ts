import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mulberry32 } from '../map/util'
import { PROBE } from './probe'

/**
 * Procedural water detail textures. No image assets: a tileable ripple normal
 * map plus a sparse "sun glint" sheet, both generated once at module load.
 *
 * The normal map comes from wrapped value noise, so it tiles seamlessly while
 * looking irregular (pure sine waves read as a repeating diagonal pattern on
 * large seas). A weak directional term is added for rivers so their ripples
 * stretch downstream.
 */

const RIPPLE_SIZE = 256
const GLINT_SIZE = 256

/** Integer hash for the wrapped value-noise lattice. */
function latticeHash(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2246822519)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** Seamless value noise in 0..1: `cells` wraps exactly at the texture edge. */
function latticeNoise(u: number, v: number, cells: number, seed: number): number {
  const x = u * cells
  const y = v * cells
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const wrap = (n: number) => ((n % cells) + cells) % cells
  const x0 = wrap(ix)
  const x1 = wrap(ix + 1)
  const y0 = wrap(iy)
  const y1 = wrap(iy + 1)
  const a = latticeHash(x0, y0, seed)
  const b = latticeHash(x1, y0, seed)
  const c = latticeHash(x0, y1, seed)
  const d = latticeHash(x1, y1, seed)
  return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy
}

function createRippleNormal(seed: number, variant: 'river' | 'sea'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = RIPPLE_SIZE
  canvas.height = RIPPLE_SIZE
  const ctx = canvas.getContext('2d')!
  const octaves = variant === 'river'
    ? [{ cells: 7, amp: 1 }, { cells: 15, amp: 0.55 }, { cells: 31, amp: 0.3 }]
    : [{ cells: 5, amp: 1 }, { cells: 11, amp: 0.55 }, { cells: 23, amp: 0.3 }, { cells: 47, amp: 0.16 }]
  const height = new Float32Array(RIPPLE_SIZE * RIPPLE_SIZE)
  for (let y = 0; y < RIPPLE_SIZE; y++) {
    const v = y / RIPPLE_SIZE
    for (let x = 0; x < RIPPLE_SIZE; x++) {
      const u = x / RIPPLE_SIZE
      let h = 0
      for (let k = 0; k < octaves.length; k++) {
        h += octaves[k].amp * latticeNoise(u, v, octaves[k].cells, seed + k * 131)
      }
      // Rivers get a weak cross-flow wave, elongated along v by the UV scale.
      if (variant === 'river') h += 0.18 * Math.sin(2 * Math.PI * (4 * u + 1.4 * v) + 1.3)
      height[y * RIPPLE_SIZE + x] = h
    }
  }

  const img = ctx.createImageData(RIPPLE_SIZE, RIPPLE_SIZE)
  const slope = variant === 'river' ? 7 : 4.2
  for (let y = 0; y < RIPPLE_SIZE; y++) {
    for (let x = 0; x < RIPPLE_SIZE; x++) {
      const xl = height[y * RIPPLE_SIZE + ((x - 1 + RIPPLE_SIZE) % RIPPLE_SIZE)]
      const xr = height[y * RIPPLE_SIZE + ((x + 1) % RIPPLE_SIZE)]
      const yt = height[((y - 1 + RIPPLE_SIZE) % RIPPLE_SIZE) * RIPPLE_SIZE + x]
      const yb = height[((y + 1) % RIPPLE_SIZE) * RIPPLE_SIZE + x]
      let nx = (xl - xr) * slope
      let ny = (yt - yb) * slope
      let nz = 1
      const len = Math.hypot(nx, ny, nz) || 1
      nx /= len
      ny /= len
      nz /= len
      const i = (y * RIPPLE_SIZE + x) * 4
      img.data[i] = (nx * 0.5 + 0.5) * 255
      img.data[i + 1] = (ny * 0.5 + 0.5) * 255
      img.data[i + 2] = (nz * 0.5 + 0.5) * 255
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 4
  return tex
}

/** Soft glow specks. `streak` stretches them along v, for flowing rivers. */
function createGlintTexture(seed: number, streak: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = GLINT_SIZE
  canvas.height = GLINT_SIZE
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, GLINT_SIZE, GLINT_SIZE)
  ctx.globalCompositeOperation = 'lighter'
  const rnd = mulberry32(seed)
  const count = streak ? 64 : 130

  for (let i = 0; i < count; i++) {
    const x = rnd() * GLINT_SIZE
    const y = rnd() * GLINT_SIZE
    const radius = (streak ? 2.2 : 1.5) + rnd() * (streak ? 3 : 2.6)
    const stretch = streak ? 5 + rnd() * 9 : 1
    const alpha = 0.08 + rnd() * 0.3
    for (const ox of [-GLINT_SIZE, 0, GLINT_SIZE]) {
      for (const oy of [-GLINT_SIZE, 0, GLINT_SIZE]) {
        ctx.save()
        ctx.translate(x + ox, y + oy)
        ctx.scale(1, stretch)
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, radius)
        g.addColorStop(0, `rgba(205, 234, 255, ${alpha.toFixed(3)})`)
        g.addColorStop(0.55, `rgba(160, 210, 240, ${(alpha * 0.42).toFixed(3)})`)
        g.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(0, 0, radius, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Soft round alpha sprite: opaque centre fading to black at the rim. */
export const waterFade = (() => {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#000000'
  ctx.fillRect(0, 0, size, size)
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, '#ffffff')
  g.addColorStop(0.5, '#cfcfcf')
  g.addColorStop(0.78, '#5a5a5a')
  g.addColorStop(1, '#000000')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2)
  ctx.fill()
  const tex = new THREE.CanvasTexture(canvas)
  tex.anisotropy = 4
  return tex
})()

/** Shared texture instances: one set for river ribbons, one for still waters. */
export const riverWaterNormal = createRippleNormal(0x51a3, 'river')
export const riverWaterGlint = createGlintTexture(0x9b17, true)
export const seaWaterNormal = createRippleNormal(0xc0ffee, 'sea')
export const seaWaterGlint = createGlintTexture(0x2b55, false)
seaWaterGlint.repeat.set(1.8, 1.8)

export const riverNormalScale = new THREE.Vector2(0.5, 0.5)
export const seaNormalScale = new THREE.Vector2(0.55, 0.55)

/** One tile of the ripple map covers this many world units. */
export const RIVER_UV_UNIT = 160
export const SEA_UV_UNIT = 520

/**
 * Advance every water texture. Called once per frame by <WaterAnimation />;
 * changing a texture offset is a uniform update, so nothing is rebuilt.
 */
export function animateWater(time: number): void {
  // Rivers: v runs upstream -> mouth, so a negative offset drifts downstream.
  riverWaterNormal.offset.set(Math.sin(time * 0.07) * 0.035, -time * 0.14)
  riverWaterGlint.offset.set(0, -time * 0.075)
  // Still waters: two slow diagonal currents, plus drifting glints.
  seaWaterNormal.offset.set(time * 0.02, time * 0.03)
  seaWaterGlint.offset.set(-time * 0.025, -time * 0.017)
}

/** Mounted once inside <Canvas>. Pauses for `?noflow` and reduced-motion users. */
export function WaterAnimation() {
  const frozen = useRef(PROBE.has('noflow'))

  useEffect(() => {
    if (PROBE.has('noflow') || typeof window === 'undefined') return
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    frozen.current = media.matches
    const onChange = (event: MediaQueryListEvent) => {
      frozen.current = event.matches
    }
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  useFrame(({ clock }) => {
    if (!frozen.current) animateWater(clock.elapsedTime)
  })

  return null
}
