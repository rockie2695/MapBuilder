import * as THREE from 'three'
import { mulberry32 } from '../map/util'

/**
 * Procedural parchment sheet. Deterministic so reloads look identical.
 */
export function createParchmentTexture(repeat = 4): THREE.CanvasTexture {
  const size = 2048
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const rnd = mulberry32(0x9e3779b9)

  ctx.fillStyle = '#d9c39c'
  ctx.fillRect(0, 0, size, size)

  // Draw each mark nine times (3x3 offsets) so the tile stays seamless.
  const wrapped = (draw: (ox: number, oy: number) => void) => {
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) draw(ox, oy)
    }
  }

  // broad mottling
  for (let i = 0; i < 180; i++) {
    const x = rnd() * size
    const y = rnd() * size
    const r = 100 + rnd() * 520
    const dark = rnd() < 0.55
    wrapped((ox, oy) => {
      ctx.save()
      ctx.translate(x + ox, y + oy)
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r)
      g.addColorStop(0, dark ? 'rgba(122, 92, 52, 0.09)' : 'rgba(255, 246, 219, 0.14)')
      g.addColorStop(0.65, dark ? 'rgba(122, 92, 52, 0.04)' : 'rgba(255, 246, 219, 0.055)')
      g.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    })
  }

  // fibres
  ctx.lineCap = 'round'
  for (let i = 0; i < 420; i++) {
    const x = rnd() * size
    const y = rnd() * size
    const len = 24 + rnd() * 130
    const angle = rnd() * Math.PI * 2
    const dx = Math.cos(angle) * len
    const dy = Math.sin(angle) * len
    ctx.strokeStyle = rnd() < 0.5 ? 'rgba(120, 92, 54, 0.07)' : 'rgba(255, 248, 224, 0.09)'
    ctx.lineWidth = 0.8 + rnd() * 1.8
    wrapped((ox, oy) => {
      ctx.beginPath()
      ctx.moveTo(x + ox, y + oy)
      ctx.lineTo(x + ox + dx, y + oy + dy)
      ctx.stroke()
    })
  }

  // fine grain
  const img = ctx.getImageData(0, 0, size, size)
  const data = img.data
  for (let i = 0; i < data.length; i += 4) {
    const n = (rnd() - 0.5) * 16
    data[i] = Math.max(0, Math.min(255, data[i] + n))
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + n))
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + n))
  }
  ctx.putImageData(img, 0, 0)

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeat, repeat)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}
