import { BoxGeometry, CanvasTexture, CircleGeometry, CylinderGeometry, Group, Mesh, SphereGeometry, SRGBColorSpace, Vector3 } from 'three'
import { SELL } from '../config.js'
import { bake } from '../bake.js'
import { fontReady, solidBox, std } from '../propkit.js'
import { buildKeeper } from './magnetStall.js'

// The SELL stall on the plaza's rim, across the player's gangway from the Magnet
// stall: a wooden booth under a green-and-white striped awning, a "SELL" board,
// a shopkeeper, cash on the counter and a big gold coin turning on top.
// Built in its local frame (front = +Z), placed by SELL.stall { x, z, yaw }.
// Static parts are baked; the coin and the shopkeeper stay live.

const S = SELL.stall
const C = S.colors
const FLOOR = 0.1

function texture(w, h, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const draw = () => paint(canvas.getContext('2d'), w, h)
  draw()
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 4
  fontReady.then(() => {
    draw()
    tex.needsUpdate = true
  })
  return tex
}

function outlined(ctx, text, x, y, size, stroke) {
  ctx.font = `700 ${size}px Fredoka, "Arial Black", sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = size * 0.15
  ctx.strokeStyle = stroke
  ctx.strokeText(text, x, y)
  ctx.fillStyle = '#ffffff'
  ctx.fillText(text, x, y)
}

function paintSign(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#4fd15a')
  g.addColorStop(1, '#23903a')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  ctx.lineWidth = 16
  ctx.strokeStyle = '#ffffff'
  ctx.strokeRect(10, 10, w - 20, h - 20)
  outlined(ctx, 'SELL', w / 2, h / 2 + 6, 150, '#0b3a14')
}

function paintCoin(ctx, w, h) {
  ctx.fillStyle = '#f2b01e'
  ctx.fillRect(0, 0, w, h)
  ctx.beginPath()
  ctx.arc(w / 2, h / 2, w * 0.38, 0, Math.PI * 2)
  ctx.fillStyle = '#ffd23a'
  ctx.fill()
  outlined(ctx, '$', w / 2, h / 2 + 6, w * 0.55, '#8a5a00')
}

function box(parent, w, h, d, m, x, y, z) {
  const mesh = new Mesh(new BoxGeometry(w, h, d), m)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

export function buildSellStall(scene) {
  const root = new Group()
  const wood = std(C.wood, { roughness: 0.8 })
  const woodDark = std(C.woodDark, { roughness: 0.85 })
  const green = std(C.stripe, { roughness: 0.6 })
  const white = std(C.stripeAlt, { roughness: 0.6 })
  const wall = std('#f1ead8', { roughness: 0.75 })
  const W = S.width
  const D = S.depth
  const hw = W / 2
  const hd = D / 2

  // Floor, back wall, side half-walls, corner posts (the back pair is taller: the awning slopes).
  box(root, W + 0.4, FLOOR + 0.02, D + 0.4, woodDark, 0, (FLOOR + 0.02) / 2, 0)
  box(root, W, 3.8, 0.25, wall, 0, FLOOR + 1.9, -hd + 0.12)
  for (const sx of [-1, 1]) {
    box(root, 0.22, 1.4, D - 0.4, wood, sx * (hw - 0.11), FLOOR + 0.9, 0)
    box(root, 0.36, 4.7, 0.36, wood, sx * (hw - 0.05), FLOOR + 2.35, -hd + 0.05)
    box(root, 0.36, 3.5, 0.36, wood, sx * (hw - 0.05), FLOOR + 1.75, hd - 0.05)
  }

  // Counter: wooden body, green stripe, white top.
  const cz = hd - 0.6
  box(root, W - 0.6, 1.1, 0.8, wood, 0, FLOOR + 0.75, cz)
  box(root, W - 0.5, 0.22, 0.82, green, 0, FLOOR + 0.95, cz + 0.01)
  box(root, W - 0.4, 0.14, 1.0, std('#f2f6fb', { roughness: 0.5 }), 0, FLOOR + 1.37, cz)

  // Striped awning, sloping down to the front, with a hanging valance.
  const pitch = 0.3
  const run = D + 1.4
  const len = run / Math.cos(pitch)
  const midY = FLOOR + 4.35
  const stripes = 8
  const sw = (W + 1.2) / stripes
  const edgeY = midY - (Math.sin(pitch) * len) / 2
  for (let i = 0; i < stripes; i++) {
    const m = i % 2 ? white : green
    const x = -(W + 1.2) / 2 + sw * (i + 0.5)
    box(root, sw, 0.2, len, m, x, midY, 0).rotation.x = pitch
    box(root, sw * 0.96, 0.36, 0.12, m, x, edgeY - 0.16, run / 2)
  }

  // The SELL board under the awning's front edge.
  const signMat = std('#ffffff', { map: texture(560, 220, paintSign), roughness: 0.6 })
  const board = new Mesh(new BoxGeometry(2.9, 0.95, 0.18), [green, green, green, green, signMat, green])
  board.position.set(0, FLOOR + 2.95, hd + 0.32)
  root.add(board)

  // Cash stacks and a coin pile on the counter.
  const bill = std('#3fc35a', { roughness: 0.6 })
  const band = std('#ffd23a', { roughness: 0.4, metalness: 0.3 })
  for (const [x, n] of [[-2.1, 4], [-1.5, 2], [1.9, 3]]) {
    for (let i = 0; i < n; i++) {
      box(root, 0.5, 0.11, 0.3, bill, x, FLOOR + 1.5 + i * 0.12, cz + 0.05).rotation.y = (i % 2) * 0.25
      box(root, 0.12, 0.115, 0.31, band, x, FLOOR + 1.5 + i * 0.12, cz + 0.05).rotation.y = (i % 2) * 0.25
    }
  }
  const coinGeo = new CylinderGeometry(0.14, 0.14, 0.06, 12)
  for (let i = 0; i < 6; i++) {
    const c = new Mesh(coinGeo, band)
    c.position.set(1.15 + (i % 3) * 0.1, FLOOR + 1.47 + i * 0.06, cz + (i % 2) * 0.08)
    root.add(c)
  }
  // Treasure crates beside the back corners (clear of the paths to the docks) and a snow heap.
  const crate = std('#a8784a', { roughness: 0.85 })
  box(root, 0.9, 0.9, 0.9, crate, -hw - 0.7, 0.45, -hd + 0.6).rotation.y = -0.3
  box(root, 0.7, 0.7, 0.7, crate, -hw - 0.65, 1.25, -hd + 0.55).rotation.y = 0.2
  box(root, 0.8, 0.8, 0.8, crate, hw + 0.65, 0.4, -hd + 0.6).rotation.y = 0.25
  const heap = new Mesh(new SphereGeometry(0.8, 10, 6), std('#f3f8ff', { roughness: 0.95 }))
  heap.scale.set(1, 0.45, 1)
  heap.position.set(hw + 0.7, 0, -hd + 1.8)
  root.add(heap)

  // Lanterns on the front posts.
  const lamp = std('#ffd56a', { emissive: '#ffb02e', emissiveIntensity: 1.2 })
  for (const sx of [-1, 1]) box(root, 0.24, 0.34, 0.24, lamp, sx * (hw - 0.05), FLOOR + 2.5, hd + 0.24)

  // Place it, then bake the static parts.
  root.position.set(S.x, 0, S.z)
  root.rotation.y = S.yaw
  const baked = bake(root, true)
  baked.position.copy(root.position)
  baked.rotation.copy(root.rotation)
  baked.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true
  })
  scene.add(baked)

  // Live parts: the shopkeeper and the gold coin over the awning.
  const live = new Group()
  live.position.copy(root.position)
  live.rotation.copy(root.rotation)
  scene.add(live)
  const keeper = buildKeeper({ shirt: '#2f9d4a', cap: '#23903a' })
  keeper.position.set(0, FLOOR + 0.2, -0.2)
  live.add(keeper)

  const coinY = midY + 1.75
  const coin = new Group()
  coin.position.y = coinY
  const rim = new Mesh(new CylinderGeometry(0.85, 0.85, 0.22, 28).rotateX(Math.PI / 2), std('#d89412', { roughness: 0.35, metalness: 0.4 }))
  rim.castShadow = true
  coin.add(rim)
  const faceMat = std('#ffffff', { map: texture(256, 256, paintCoin), roughness: 0.4, metalness: 0.2 })
  for (const s of [-1, 1]) {
    const face = new Mesh(new CircleGeometry(0.82, 28), faceMat)
    face.position.z = s * 0.115
    if (s < 0) face.rotation.y = Math.PI
    coin.add(face)
  }
  live.add(coin)
  const pole = new Mesh(new CylinderGeometry(0.07, 0.07, 0.9, 6), woodDark)
  pole.position.y = midY + 0.5
  live.add(pole)

  // Colliders (world space): walls, counter, crates and the awning.
  const c = Math.cos(S.yaw)
  const s = Math.sin(S.yaw)
  const toWorld = (x, z) => [S.x + x * c + z * s, S.z - x * s + z * c]
  const solid = (hx, hy, hz, x, y, z) => {
    const [wx, wz] = toWorld(x, z)
    solidBox(hx, hy, hz, wx, y, wz, S.yaw)
  }
  solid(hw, 1.9, 0.15, 0, FLOOR + 1.9, -hd + 0.12)
  for (const sx of [-1, 1]) solid(0.2, 1.75, hd, sx * (hw - 0.05), FLOOR + 1.75, 0)
  solid(hw - 0.2, 0.72, 0.5, 0, FLOOR + 0.72, cz)
  solid(0.5, 0.85, 0.5, -hw - 0.7, 0.85, -hd + 0.6)
  solid(0.45, 0.45, 0.45, hw + 0.65, 0.45, -hd + 0.6)
  solid(hw + 0.6, 0.15, run / 2, 0, midY, 0)

  // Where the prompt is measured from: just in front of the counter.
  const [fx, fz] = toWorld(0, hd + 0.8)
  const front = new Vector3(fx, 0, fz)

  let t = 0
  return {
    front,
    update(dt) {
      t += dt
      coin.rotation.y += dt * 1.2
      coin.position.y = coinY + Math.sin(t * 1.8) * 0.12
      keeper.userData.head.rotation.y = Math.sin(t * 0.8 + 2) * 0.35
      keeper.position.y = FLOOR + 0.2 + Math.abs(Math.sin(t * 2.2)) * 0.02
    },
  }
}
