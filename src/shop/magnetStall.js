import { BoxGeometry, CanvasTexture, CylinderGeometry, Group, Mesh, SphereGeometry, SRGBColorSpace, Vector3 } from 'three'
import { MAGNETS } from '../config.js'
import { bake } from '../bake.js'
import { fontReady, solidBox, std } from '../propkit.js'
import { buildMagnet } from './magnetModels.js'

// The MAGNETS stall on the plaza's rim beside the player's dock: a wooden
// booth with a blue gabled roof, a "MAGNETS" board over the counter, a
// shopkeeper, a few magnets on display and a big magnet turning on the roof.
// Built in its local frame (front = +Z), placed by MAGNETS.stall { x, z, yaw }.
// Static parts are baked; the roof magnet and the shopkeeper stay live.

const S = MAGNETS.stall
const C = S.colors
const FLOOR = 0.1 // a low wooden step on the plaza deck (under the autostep height)

function paintSign(canvas) {
  canvas.width = 1024
  canvas.height = 220
  const ctx = canvas.getContext('2d')
  const g = ctx.createLinearGradient(0, 0, 0, canvas.height)
  g.addColorStop(0, '#3d7cf2')
  g.addColorStop(1, '#1d4fb0')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.lineWidth = 16
  ctx.strokeStyle = '#ffffff'
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20)
  ctx.font = '700 150px Fredoka, "Arial Black", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 22
  ctx.strokeStyle = '#0b1a3a'
  ctx.strokeText('MAGNETS', canvas.width / 2, canvas.height / 2 + 6)
  ctx.fillStyle = '#ffffff'
  ctx.fillText('MAGNETS', canvas.width / 2, canvas.height / 2 + 6)
  return canvas
}

function box(parent, w, h, d, m, x, y, z) {
  const mesh = new Mesh(new BoxGeometry(w, h, d), m)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

// A blocky shopkeeper (cap, face, shirt), standing behind the counter.
export function buildKeeper({ shirt = '#2b5fe0', cap = '#e5383b' } = {}) {
  const g = new Group()
  const skin = std('#ffcf9e')
  box(g, 0.32, 0.8, 0.32, std('#26324a'), -0.18, 0.4, 0)
  box(g, 0.32, 0.8, 0.32, std('#26324a'), 0.18, 0.4, 0)
  box(g, 0.78, 0.85, 0.42, std(shirt), 0, 1.22, 0)
  box(g, 0.5, 0.86, 0.43, std('#f2f6fb'), 0, 1.22, 0.01) // white apron front
  box(g, 0.24, 0.78, 0.26, skin, -0.52, 1.25, 0.08).rotation.x = -0.5
  box(g, 0.24, 0.78, 0.26, skin, 0.52, 1.25, 0.08).rotation.x = -0.5
  const head = new Group()
  head.position.y = 1.65
  box(head, 0.58, 0.58, 0.58, skin, 0, 0.29, 0)
  box(head, 0.62, 0.2, 0.62, std(cap), 0, 0.62, 0)
  box(head, 0.5, 0.06, 0.3, std(cap), 0, 0.54, 0.4) // the cap's brim
  box(head, 0.08, 0.1, 0.02, std('#1b1b1b'), -0.12, 0.33, 0.3)
  box(head, 0.08, 0.1, 0.02, std('#1b1b1b'), 0.12, 0.33, 0.3)
  box(head, 0.2, 0.04, 0.02, std('#7a3b2a'), 0, 0.17, 0.3)
  g.add(head)
  g.userData.head = head
  for (const m of g.children) m.castShadow = true
  return g
}

export function buildMagnetStall(scene) {
  const root = new Group()
  const wood = std(C.wood, { roughness: 0.8 })
  const woodDark = std(C.woodDark, { roughness: 0.85 })
  const roof = std(C.roof, { roughness: 0.55 })
  const roofEdge = std(C.roofEdge, { roughness: 0.55 })
  const white = std(C.counter, { roughness: 0.5 })
  const wall = std('#d6e6f7', { roughness: 0.7 })
  const W = S.width
  const D = S.depth
  const hw = W / 2
  const hd = D / 2

  // Floor, back wall, side half-walls, corner posts.
  box(root, W + 0.4, FLOOR + 0.02, D + 0.4, woodDark, 0, (FLOOR + 0.02) / 2, 0)
  box(root, W, 3.3, 0.25, wall, 0, FLOOR + 1.85, -hd + 0.12)
  for (const sx of [-1, 1]) {
    box(root, 0.22, 1.4, D - 0.4, wood, sx * (hw - 0.11), FLOOR + 0.9, 0)
    for (const sz of [-1, 1]) box(root, 0.36, 3.6, 0.36, wood, sx * (hw - 0.05), FLOOR + 1.9, sz * (hd - 0.05))
  }
  // Shelves on the back wall with little crates.
  for (const y of [1.5, 2.4]) box(root, W - 1, 0.12, 0.5, wood, 0, FLOOR + y, -hd + 0.45)
  for (const x of [-2.3, -1.2, 1.4, 2.4]) box(root, 0.5, 0.4, 0.4, std('#c9a46a', { roughness: 0.8 }), x, FLOOR + 1.76, -hd + 0.45)

  // Counter: wooden body, blue stripe, white top.
  const cz = hd - 0.6
  box(root, W - 0.6, 1.1, 0.8, wood, 0, FLOOR + 0.75, cz)
  box(root, W - 0.5, 0.22, 0.82, std(C.sign, { roughness: 0.5 }), 0, FLOOR + 0.95, cz + 0.01)
  box(root, W - 0.4, 0.14, 1.0, white, 0, FLOOR + 1.37, cz)

  // Gabled roof, ridge along X, white trim.
  const pitch = 0.42
  const slope = (D + 1.4) / 2 / Math.cos(pitch)
  const ridgeY = FLOOR + 3.75 + Math.tan(pitch) * ((D + 1.4) / 2)
  for (const sz of [-1, 1]) {
    const p = box(root, W + 1.2, 0.26, slope, roof, 0, ridgeY - (Math.sin(pitch) * slope) / 2, (sz * Math.cos(pitch) * slope) / 2)
    p.rotation.x = sz * pitch
    const edge = box(root, W + 1.3, 0.16, 0.3, roofEdge, 0, ridgeY - Math.sin(pitch) * slope - 0.05, sz * Math.cos(pitch) * slope)
    edge.rotation.x = sz * pitch
  }
  box(root, W + 1.3, 0.22, 0.34, white, 0, ridgeY + 0.08, 0)
  // Gable ends (triangle-ish stack of boards).
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) {
    const w = (D + 0.6) * (1 - i / 4.4)
    box(root, 0.2, 0.42, w, roofEdge, sx * (hw + 0.3), FLOOR + 3.85 + i * 0.42, 0)
  }

  // The MAGNETS board over the counter, leaning out a little.
  const canvas = paintSign(document.createElement('canvas'))
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 4
  fontReady.then(() => {
    paintSign(canvas)
    tex.needsUpdate = true
  })
  const signMat = std('#ffffff', { map: tex, roughness: 0.6 })
  const board = new Mesh(new BoxGeometry(5.6, 1.2, 0.18), [roofEdge, roofEdge, roofEdge, roofEdge, signMat, roofEdge])
  board.position.set(0, FLOOR + 3.25, hd + 0.35)
  board.rotation.x = -0.12
  root.add(board)

  // Magnets on display along the counter.
  for (const [i, x] of [[0, -2.2], [1, -1.4], [2, 1.5], [3, 2.3]]) {
    const m = buildMagnet(MAGNETS.list[i].look)
    m.scale.setScalar(0.42)
    m.position.set(x, FLOOR + 1.44, cz + 0.1)
    m.rotation.y = (x < 0 ? 0.4 : -0.4)
    root.add(m)
  }
  // Crates by the front corners and a snow heap.
  const crate = std('#a8784a', { roughness: 0.85 })
  // (Beside the back corners, so the paths to the docks either side stay clear.)
  box(root, 0.9, 0.9, 0.9, crate, hw + 0.7, 0.45, -hd + 0.6).rotation.y = 0.3
  box(root, 0.7, 0.7, 0.7, crate, hw + 0.65, 1.25, -hd + 0.55).rotation.y = -0.2
  box(root, 0.8, 0.8, 0.8, crate, -hw - 0.65, 0.4, -hd + 0.6).rotation.y = -0.25
  const heap = new Mesh(new SphereGeometry(0.8, 10, 6), std('#f3f8ff', { roughness: 0.95 }))
  heap.scale.set(1, 0.45, 1)
  heap.position.set(-hw - 0.7, 0, -hd + 1.8)
  root.add(heap)

  // Lanterns on the front posts.
  const lamp = std('#ffd56a', { emissive: '#ffb02e', emissiveIntensity: 1.2 })
  for (const sx of [-1, 1]) box(root, 0.24, 0.34, 0.24, lamp, sx * (hw - 0.05), FLOOR + 3.0, hd + 0.24)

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

  // Live parts: the shopkeeper and the big roof magnet.
  const live = new Group()
  live.position.copy(root.position)
  live.rotation.copy(root.rotation)
  scene.add(live)
  const keeper = buildKeeper()
  keeper.position.set(0, FLOOR + 0.2, -0.2)
  live.add(keeper)
  const big = buildMagnet({ body: '#e5383b', tip: '#ffffff', glow: null, shape: 'u' })
  big.scale.setScalar(1.6)
  const bigWrap = new Group()
  bigWrap.position.set(0, ridgeY + 0.2, 0)
  bigWrap.add(big)
  live.add(bigWrap)
  const pole = new Mesh(new CylinderGeometry(0.06, 0.06, 0.5, 6), std('#3a3f47', { metalness: 0.7 }))
  pole.position.set(0, ridgeY + 0.2, 0)
  live.add(pole)

  // Colliders (world space): floor edge stays walkable; walls, counter, posts, crates block.
  const c = Math.cos(S.yaw)
  const s = Math.sin(S.yaw)
  const toWorld = (x, z) => [S.x + x * c + z * s, S.z - x * s + z * c]
  const solid = (hx, hy, hz, x, y, z) => {
    const [wx, wz] = toWorld(x, z)
    solidBox(hx, hy, hz, wx, y, wz, S.yaw)
  }
  solid(hw, 1.65, 0.15, 0, FLOOR + 1.85, -hd + 0.12)
  for (const sx of [-1, 1]) solid(0.2, 1.9, hd, sx * (hw - 0.05), FLOOR + 1.9, 0)
  solid(hw - 0.2, 0.72, 0.5, 0, FLOOR + 0.72, cz)
  solid(0.5, 0.85, 0.5, hw + 0.7, 0.85, -hd + 0.6)
  solid(0.45, 0.45, 0.45, -hw - 0.65, 0.45, -hd + 0.6)
  solid(hw + 0.6, 0.15, hd + 1, 0, ridgeY - 0.6, 0) // the roof (so nothing walks through it from above)

  // Where the prompt is measured from: just in front of the counter.
  const [fx, fz] = toWorld(0, hd + 0.8)
  const front = new Vector3(fx, 0, fz)

  let t = 0
  return {
    front,
    update(dt) {
      t += dt
      bigWrap.rotation.y += dt * 0.8
      bigWrap.position.y = ridgeY + 0.2 + Math.sin(t * 1.6) * 0.12
      keeper.userData.head.rotation.y = Math.sin(t * 0.7) * 0.35
      keeper.position.y = FLOOR + 0.2 + Math.abs(Math.sin(t * 2)) * 0.02
    },
  }
}
