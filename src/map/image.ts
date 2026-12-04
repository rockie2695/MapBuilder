/** Reads a user image and returns a size-capped data URL for the map underlay. */

const MAX_SIDE = 2048
const MAX_BYTES = 1_400_000

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('image decode failed'))
    img.src = src
  })
}

/** Downscales through a canvas until the data URL fits the storage budget. */
export async function readUnderlayImage(file: File): Promise<string> {
  let dataUrl = await readFile(file)
  if (dataUrl.length <= MAX_BYTES) return dataUrl

  let img: HTMLImageElement
  try {
    img = await loadImage(dataUrl)
  } catch {
    return dataUrl
  }

  let scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height))
  for (let attempt = 0; attempt < 4; attempt++) {
    const w = Math.max(16, Math.round(img.width * scale))
    const h = Math.max(16, Math.round(img.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) break
    ctx.drawImage(img, 0, 0, w, h)
    dataUrl = canvas.toDataURL('image/jpeg', 0.82)
    if (dataUrl.length <= MAX_BYTES) return dataUrl
    scale *= 0.7
  }
  return dataUrl
}