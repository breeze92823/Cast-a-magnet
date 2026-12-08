// The name over another player's head, with their Bloxity profile picture.
import { CanvasTexture, SRGBColorSpace, Sprite, SpriteMaterial } from 'three'
import { fontReady } from './propkit.js'

const W = 512
const H = 112
const HEIGHT = 0.4 // m

export function createNameTag() {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  const sprite = new Sprite(new SpriteMaterial({ map: texture, transparent: true, depthWrite: false }))
  sprite.scale.set((HEIGHT * W) / H, HEIGHT, 1)
  let name = ''
  let pfp = null
  let image = null

  function paint() {
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, W, H)
    ctx.font = '700 60px Fredoka, sans-serif'
    const pic = image ? 106 : 0 // picture + gap
    const textW = Math.min(ctx.measureText(name).width, W - pic - 28)
    let x = (W - textW - pic) / 2
    if (image) {
      ctx.save()
      ctx.beginPath()
      ctx.arc(x + 46, H / 2, 46, 0, Math.PI * 2)
      ctx.fillStyle = '#ffffff'
      ctx.fill()
      ctx.clip()
      ctx.drawImage(image, x, H / 2 - 46, 92, 92)
      ctx.restore()
      x += pic
    }
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 12
    ctx.strokeStyle = '#14213a'
    ctx.strokeText(name, x, H / 2 + 3, textW)
    ctx.fillStyle = '#ffffff'
    ctx.fillText(name, x, H / 2 + 3, textW)
    texture.needsUpdate = true
  }

  function load(url) {
    image = null
    if (!/^https?:\/\//i.test(url)) return
    const img = new Image()
    img.crossOrigin = 'anonymous' // a picture without CORS just fails to load
    img.onload = () => {
      if (url !== pfp) return
      image = img
      paint()
    }
    img.src = url
  }

  return {
    sprite,
    set(nextName, nextPfp = '') {
      if (nextName === name && nextPfp === pfp) return
      name = nextName
      if (nextPfp !== pfp) {
        pfp = nextPfp
        load(pfp)
      }
      paint()
      fontReady.then(paint)
    },
    dispose() {
      texture.dispose()
      sprite.material.dispose()
    },
  }
}
