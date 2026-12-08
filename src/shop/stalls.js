// The plaza's other stalls (STALLS in config): EGGS, CREW, FUSE MACHINE, MERCHANT, and UPGRADES
// with the REBIRTH SHOP beside it. Each has a prompt (E, or tap it) that opens its window or
// scene. Built in a local frame (front = +Z), static parts baked, a few live parts on top.
import {
  BoxGeometry, CanvasTexture, CylinderGeometry, Group, Mesh, MeshBasicMaterial, OctahedronGeometry, PlaneGeometry,
  SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3,
} from 'three'
import { CHESTS, EGGS, STALLS } from '../config.js'
import { bake } from '../bake.js'
import { fontReady, label, neon, solidBox, std } from '../propkit.js'
import { buildChest, buildEgg } from '../creatures.js'
import { onKey } from '../input.js'
import { player } from '../player.js'
import * as prog from '../progression.js'
import { buildKeeper } from './magnetStall.js'
import { modal } from './modal.js'
import { openShowroom } from './showroom.js'
import { rebirthShopWindow, upgradesWindow } from './upgradeShop.js'
import { merchantWindow, formatTime, updateMerchant } from './merchantShop.js'
import { fuseCount, fuseWindow } from './fuseShop.js'
import { updateWindows } from './window.js'
import { button } from './dom.js'
import './shop.css'

const FLOOR = 0.1

function box(parent, w, h, d, m, x, y, z) {
  const mesh = new Mesh(new BoxGeometry(w, h, d), m)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}
function cyl(parent, rt, rb, h, m, x, y, z, s = 16) {
  const mesh = new Mesh(new CylinderGeometry(rt, rb, h, s), m)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

// A painted board with outlined text, repainted once Fredoka has loaded.
function sign(parent, text, bg, w, h, x, y, z, fg = '#ffffff') {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = Math.round((512 * h) / w)
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 4
  const draw = () => {
    const ctx = c.getContext('2d')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 10
    ctx.strokeRect(5, 5, c.width - 10, c.height - 10)
    let size = Math.round(c.height * 0.62)
    do ctx.font = `700 ${size}px Fredoka, "Arial Black", sans-serif`
    while (ctx.measureText(text).width > c.width - 44 && (size -= 3) > 20)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.lineWidth = size * 0.18
    ctx.strokeStyle = '#14141c'
    ctx.strokeText(text, c.width / 2, c.height * 0.54)
    ctx.fillStyle = fg
    ctx.fillText(text, c.width / 2, c.height * 0.54)
    tex.needsUpdate = true
  }
  draw()
  fontReady.then(draw)
  const face = std('#ffffff', { map: tex, roughness: 0.6 })
  const edge = std(bg, { roughness: 0.6 })
  const mesh = new Mesh(new BoxGeometry(w, h, 0.16), [edge, edge, edge, edge, face, edge])
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

// Builds a stall at `at` { x, z, yaw }: build(parts) fills the static parts; returns helpers.
function place(scene, at, build) {
  const parts = new Group()
  build(parts)
  parts.position.set(at.x, 0, at.z)
  parts.rotation.y = at.yaw
  const baked = bake(parts, true)
  baked.position.copy(parts.position)
  baked.rotation.copy(parts.rotation)
  baked.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true
  })
  scene.add(baked)
  const live = new Group()
  live.position.copy(parts.position)
  live.rotation.copy(parts.rotation)
  scene.add(live)
  const c = Math.cos(at.yaw)
  const s = Math.sin(at.yaw)
  const toWorld = (x, z) => new Vector3(at.x + x * c + z * s, 0, at.z - x * s + z * c)
  return {
    live,
    toWorld,
    solid(hx, hy, hz, x, y, z) {
      const p = toWorld(x, z)
      solidBox(hx, hy, hz, p.x, y, p.z, at.yaw)
    },
  }
}

// Posts, floor and back wall every booth shares.
function frame(g, w, d, { wood, wall, floor, height = 3.4 }) {
  box(g, w + 0.4, FLOOR + 0.02, d + 0.4, floor, 0, (FLOOR + 0.02) / 2, 0)
  box(g, w, height - 0.4, 0.22, wall, 0, FLOOR + (height - 0.4) / 2, -d / 2 + 0.12)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.32, height, 0.32, wood, sx * (w / 2 - 0.05), FLOOR + height / 2, sz * (d / 2 - 0.05))
}
function boothSolids(st, w, d) {
  st.solid(w / 2, 1.6, 0.15, 0, 1.7, -d / 2 + 0.12)
  for (const sx of [-1, 1]) st.solid(0.17, 1.8, d / 2, sx * (w / 2 - 0.05), 1.9, 0)
}

function eggStall(scene) {
  const W = 5.2
  const D = 3.4
  const st = place(scene, STALLS.eggs, (g) => {
    const wood = std('#c4895a', { roughness: 0.8 })
    const white = std('#ffffff', { roughness: 0.6 })
    const yellow = std('#ffe27a', { roughness: 0.6 })
    frame(g, W, D, { wood, wall: std('#d8a877'), floor: std('#e8cfa0'), height: 3.4 })
    const n = 7
    for (let i = 0; i < n; i++) {
      const x = -W / 2 - 0.2 + (i + 0.5) * ((W + 0.4) / n)
      const m = i % 2 ? white : yellow
      box(g, (W + 0.4) / n, 0.18, D + 0.7, m, x, 3.75, 0).rotation.x = 0.17
      const s = cyl(g, 0.4, 0.4, 0.16, m, x, 3.42, D / 2 + 0.32)
      s.rotation.x = Math.PI / 2
    }
    box(g, W - 0.5, 0.95, 0.8, std('#27d3ee'), 0, FLOOR + 0.5, D / 2 - 0.55)
    box(g, W - 0.3, 0.14, 0.95, white, 0, FLOOR + 1.04, D / 2 - 0.55)
    sign(g, 'EGGS', '#ffa878', 3.2, 0.9, 0, 3.95, D / 2 + 0.45)
  })
  const eggs = [EGGS[1], EGGS[0], EGGS[3]].map((e, i) => {
    const egg = buildEgg(e.look)
    egg.scale.setScalar(i === 1 ? 0.52 : 0.38)
    egg.position.set((i - 1) * 1.5, FLOOR + 1.1, D / 2 - 0.55)
    st.live.add(egg)
    return egg
  })
  boothSolids(st, W, D)
  st.solid(W / 2 - 0.2, 0.55, 0.45, 0, 0.6, D / 2 - 0.55)
  return {
    points: [{ at: st.toWorld(0, D / 2 + 0.7), title: 'EGG SHOP', text: 'Browse Eggs', open: () => openShowroom('egg') }],
    update(t) {
      eggs.forEach((e, i) => (e.rotation.y = t * 0.6 + i))
    },
  }
}

function crewStall(scene) {
  const W = 5.2
  const D = 3.4
  const st = place(scene, STALLS.crew, (g) => {
    const wood = std('#8a5a36', { roughness: 0.8 })
    const white = std('#ffffff', { roughness: 0.6 })
    frame(g, W, D, { wood, wall: std('#d8b184'), floor: std('#e8cfa0') })
    for (let i = 0; i < 6; i++) box(g, (W + 0.8) / 6 - 0.03, 0.18, D + 0.9, std('#a8ece4', { roughness: 0.6 }), -W / 2 - 0.4 + (i + 0.5) * ((W + 0.8) / 6), 3.75, 0).rotation.x = 0.22
    box(g, W + 0.9, 0.18, 0.2, white, 0, 3.3, D / 2 + 0.4)
    box(g, 2.6, 0.5, 1.3, wood, 0, FLOOR + 0.3, 0.5)
    for (const [x, s] of [[-1.95, 0.65], [1.95, 0.5]]) box(g, s, s, s, std('#d8a860'), x, FLOOR + s / 2, 1.1)
    for (const sx of [-1, 1]) box(g, 0.1, 2.4, 0.1, white, -2.05 + sx * 0.2, 1.6, 1.5).rotation.z = sx * 0.35
    sign(g, 'CREW', '#2fb8c8', 3.2, 0.85, 0, 3.0, D / 2 + 0.3)
  })
  const chest = buildChest(CHESTS[0].look)
  chest.group.scale.setScalar(0.72)
  chest.group.position.set(0, FLOOR + 0.55, 0.5)
  st.live.add(chest.group)
  boothSolids(st, W, D)
  st.solid(1.3, 0.8, 0.65, 0, 0.85, 0.5)
  return {
    points: [{ at: st.toWorld(0, D / 2 + 0.7), title: 'CREW SHOP', text: 'Browse Chests', open: () => openShowroom('chest') }],
    update(t) {
      chest.lid.rotation.x = -Math.max(0, Math.sin(t * 1.3)) * 0.18
    },
  }
}

function merchantStall(scene) {
  const W = 4.8
  const D = 3.2
  const st = place(scene, STALLS.merchant, (g) => {
    const wood = std('#3a2618', { roughness: 0.85 })
    const roof = std('#4a3048', { roughness: 0.7 })
    frame(g, W, D, { wood, wall: std('#5b3a22'), floor: std('#6b4a32') })
    for (const sz of [-1, 1]) box(g, W + 1, 0.22, D / 2 + 0.7, roof, 0, 3.85, sz * (D / 4 + 0.2)).rotation.x = sz * 0.4
    box(g, W + 1.1, 0.2, 0.3, wood, 0, 4.35, 0)
    box(g, W - 0.4, 1.0, 0.8, wood, 0, FLOOR + 0.55, D / 2 - 0.55)
    box(g, W - 0.2, 0.14, 0.95, std('#2fae8e'), 0, FLOOR + 1.12, D / 2 - 0.55)
    for (const [i, color] of ['#b05cff', '#7dea5c', '#ff4f62', '#4fb8ff'].entries()) {
      const x = [-1.7, -1.1, 1.1, 1.7][i]
      const glass = std(color, { emissive: color, emissiveIntensity: 0.7, roughness: 0.2 })
      cyl(g, 0.17, 0.22, 0.34, glass, x, FLOOR + 1.36, D / 2 - 0.55)
      cyl(g, 0.07, 0.07, 0.18, glass, x, FLOOR + 1.62, D / 2 - 0.55)
      cyl(g, 0.09, 0.09, 0.08, std('#c97a34'), x, FLOOR + 1.74, D / 2 - 0.55)
    }
    for (const sx of [-1, 1]) box(g, 0.26, 0.38, 0.26, std('#8affd8', { emissive: '#2fd8a0', emissiveIntensity: 1.3 }), sx * (W / 2 - 0.05), 2.7, D / 2 + 0.2)
    sign(g, 'MERCHANT', '#1f8a8c', 3.4, 0.8, 0, 3.05, D / 2 + 0.32)
  })
  const keeper = buildKeeper({ shirt: '#1d2a5c', cap: '#14141c' })
  keeper.position.set(0, FLOOR + 0.1, -0.3)
  st.live.add(keeper)
  boothSolids(st, W, D)
  st.solid(W / 2 - 0.2, 0.6, 0.45, 0, 0.65, D / 2 - 0.55)

  // A floating note above the stall when something special is in stock.
  let tag = null
  let tagText = ''
  const setTag = (text, color) => {
    if (text === tagText) return
    tagText = text
    if (tag) {
      st.live.remove(tag)
      tag.material.map.dispose()
      tag.material.dispose()
      tag = null
    }
    if (!text) return
    tag = label(text, text.includes('\n') ? 1.7 : 0.9, { color, outline: '#14141c' })
    tag.position.set(0, 5.4, 0)
    st.live.add(tag)
  }
  return {
    points: [{ at: st.toWorld(0, D / 2 + 0.7), title: 'MERCHANT', text: 'Browse Potions', open: (at) => merchantWindow.open(at) }],
    update(t, secondsTick, announce) {
      keeper.userData.head.rotation.y = Math.sin(t * 0.7) * 0.35
      if (!secondsTick) return
      const rare = ['mythic', 'legendary', 'epic']
      const special = ['diamond', 'cosmic', 'festive', 'icicle', 'blood', 'gold', 'luck4l'].map(prog.potionById).filter((p) => prog.stockOf(p.id) > 0)
      special.sort((a, b) => rare.indexOf(a.rarity) - rare.indexOf(b.rarity))
      const best = special[0]
      const left = formatTime(prog.restockIn())
      setTag(best ? `${best.rarity.toUpperCase()} STOCK!\n${left}` : '', best?.rarity === 'epic' ? '#d89aff' : '#ff6a70')
      announce(best)
    },
  }
}

function upgradeStall(scene) {
  const D = 3
  const st = place(scene, STALLS.upgrades, (g) => {
    const wood = std('#8a5a36', { roughness: 0.8 })
    const yellow = std('#ffc82a', { roughness: 0.6 })
    const pink = std('#f23fd0', { roughness: 0.6 })
    const floor = std('#a8784a')
    // Upgrades on the left (seen from the front), the Rebirth Shop on the right.
    const a = new Group()
    a.position.x = -1.9
    frame(a, 3.7, D, { wood, wall: std('#7a8496'), floor })
    box(a, 4, 1.2, 0.3, yellow, 0, 4.0, D / 2 - 0.3)
    box(a, 2.4, 0.5, 0.3, yellow, 0, 4.8, D / 2 - 0.3)
    box(a, 4.1, 0.2, D + 0.3, yellow, 0, 3.5, 0)
    box(a, 3.4, 1.05, 0.7, wood, 0, FLOOR + 0.55, D / 2 - 0.45)
    box(a, 3.5, 0.55, 0.12, yellow, 0, FLOOR + 0.6, D / 2 - 0.05)
    box(a, 3.7, 0.14, 0.9, wood, 0, FLOOR + 1.14, D / 2 - 0.45)
    box(a, 0.5, 0.3, 0.4, std('#5a6570', { metalness: 0.6 }), -1.1, FLOOR + 1.36, D / 2 - 0.45)
    sign(a, 'UPGRADES', '#f2b01e', 3.1, 0.85, 0, 3.15, D / 2 + 0.3)
    g.add(a)
    const b = new Group()
    b.position.x = 1.9
    frame(b, 3.5, D, { wood, wall: std('#8a3ad8'), floor, height: 3 })
    for (let i = 0; i < 7; i++) box(b, 0.52, 0.18, D + 0.8, pink, -1.65 + i * 0.55, 3.25, 0).rotation.x = 0.24
    box(b, 3.2, 1.05, 0.7, wood, 0, FLOOR + 0.55, D / 2 - 0.45)
    box(b, 3.3, 0.55, 0.12, pink, 0, FLOOR + 0.6, D / 2 - 0.05)
    box(b, 3.5, 0.14, 0.9, wood, 0, FLOOR + 1.14, D / 2 - 0.45)
    for (const [i, x] of [-0.9, 0, 0.9].entries()) {
      cyl(b, 0.3, 0.3, 0.1, std(['#ffd23a', '#4fb8ff', '#c47bff'][i], { emissiveIntensity: 0.5, emissive: '#331a55' }), x, 2.1, -D / 2 + 0.3).rotation.x = Math.PI / 2
    }
    sign(b, 'REBIRTH SHOP', '#a82fe0', 3.2, 0.7, 0, 2.62, D / 2 + 0.3)
    g.add(b)
    cyl(g, 0.5, 0.5, 1.1, std('#e8741f'), 4.1, FLOOR + 0.55, 0.9)
  })
  const keeper = buildKeeper({ shirt: '#2fa8c8', cap: '#ffd23a' })
  keeper.position.set(-1.9, FLOOR + 0.1, -0.4)
  st.live.add(keeper)
  // The gear with an up arrow on top.
  const gear = new Group()
  const gold = std('#ffd23a', { roughness: 0.4 })
  const ring = new Mesh(new TorusGeometry(0.62, 0.2, 8, 24), gold)
  gear.add(ring)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    box(gear, 0.32, 0.32, 0.3, gold, Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0).rotation.z = a
  }
  cyl(gear, 0.55, 0.55, 0.16, std('#23406a'), 0, 0, 0).rotation.x = Math.PI / 2
  const green = std('#5dea4a', { emissive: '#1f8a2c', emissiveIntensity: 0.5 })
  const head = cyl(gear, 0, 0.42, 0.42, green, 0, 0.18, 0.14, 4)
  head.rotation.y = Math.PI / 4
  box(gear, 0.24, 0.4, 0.14, green, 0, -0.22, 0.14)
  gear.position.set(-1.9, 6.1, D / 2 - 0.3)
  st.live.add(gear)
  const orb = new Mesh(new TorusGeometry(0.52, 0.16, 8, 28), neon('#c47bff', 1.4))
  orb.position.set(1.9, 4.4, 0.3)
  st.live.add(orb)
  const core = new Mesh(new OctahedronGeometry(0.28), std('#ffd23a', { emissive: '#ffb02e', emissiveIntensity: 0.7 }))
  core.position.copy(orb.position)
  st.live.add(core)

  st.solid(3.9, 1.6, 0.15, 0, 1.7, -D / 2 + 0.12)
  st.solid(3.7, 0.62, 0.4, 0, 0.7, D / 2 - 0.45)
  for (const x of [-3.7, 0, 3.6]) st.solid(0.17, 1.8, D / 2, x, 1.9, 0)
  st.solid(0.5, 0.55, 0.5, 4.1, 0.65, 0.9)
  return {
    points: [
      { at: st.toWorld(-2, D / 2 + 0.7), title: 'UPGRADES', text: 'View Upgrades', open: (at) => upgradesWindow.open(at) },
      { at: st.toWorld(2, D / 2 + 0.7), title: 'REBIRTH SHOP', text: 'Spend Tokens', open: (at) => rebirthShopWindow.open(at) },
    ],
    update(t) {
      keeper.userData.head.rotation.y = Math.sin(t * 0.8 + 1) * 0.35
      gear.rotation.z = Math.sin(t * 0.9) * 0.18
      orb.rotation.y = t * 1.1
      core.rotation.y = -t * 1.8
    },
  }
}

function fuseStall(scene) {
  const st = place(scene, STALLS.fuse, (g) => {
    const navy = std('#1d2a4a', { roughness: 0.5, metalness: 0.3 })
    const steel = std('#8d96a8', { roughness: 0.35, metalness: 0.7 })
    const blue = std('#2f8cff', { roughness: 0.4 })
    box(g, 5.4, 0.28, 3.4, navy, 0, 0.14, 0)
    for (const x of [-2.5, 2.5]) for (const z of [-1.4, 1.4]) cyl(g, 0.18, 0.2, 0.3, steel, x, 0.43, z)
    for (const sx of [-1, 1]) {
      cyl(g, 0.55, 0.65, 0.5, navy, sx * 1.9, 0.53, 0.2)
      cyl(g, 0.32, 0.38, 2.4, blue, sx * 1.9, 1.9, 0.2)
      cyl(g, 0.46, 0.46, 0.2, steel, sx * 1.9, 3.1, 0.2)
      cyl(g, 0.3, 0.3, 0.3, std(sx < 0 ? '#e5383b' : '#cfe4ff'), sx * 1.9, 3.35, 0.2)
    }
    cyl(g, 1.05, 1.2, 0.55, navy, 0, 0.55, 0.2, 24)
    cyl(g, 0.98, 0.98, 0.3, steel, 0, 3.0, 0.2, 24)
    box(g, 0.4, 3.6, 0.4, std('#8a5a36'), -1.2, 1.9, -1.2)
    box(g, 0.4, 3.6, 0.4, std('#8a5a36'), 1.2, 1.9, -1.2)
    sign(g, 'FUSE MACHINE', '#14203a', 3.8, 0.8, 0, 3.55, 1.05, '#7ff0ff')
  })
  const tube = new Mesh(new CylinderGeometry(0.78, 0.78, 2.1, 24), std('#bfeaff', { transparent: true, opacity: 0.45, roughness: 0.1, emissive: '#2a77b0', emissiveIntensity: 0.4 }))
  tube.position.set(0, 1.9, 0.2)
  st.live.add(tube)
  const sparkMat = neon('#3fe8ff', 1.6)
  const sparks = [0, 1, 2].map((i) => {
    const s = new Mesh(new SphereGeometry(0.2, 10, 8), sparkMat)
    st.live.add(s)
    return { s, i }
  })
  const arcMat = new MeshBasicMaterial({ color: '#7ff0ff', toneMapped: false })
  const arcs = [-1, 1].map((sx) => {
    const a = new Mesh(new PlaneGeometry(1.2, 0.09), arcMat)
    a.position.set(sx * 1.2, 2.2, 0.35)
    st.live.add(a)
    return a
  })
  let tag = null
  let shown = -1
  st.solid(2.7, 1.6, 1.5, 0, 1.6, -0.1)
  return {
    points: [{ at: st.toWorld(0, 2.3), title: 'FUSE MACHINE', text: 'Fuse', open: (at) => fuseWindow.open(at) }],
    update(t) {
      for (const { s, i } of sparks) {
        s.position.set(Math.cos(t * 2.4 + i * 2.1) * 0.4, 1.9 + Math.sin(t * 1.7 + i * 2) * 0.8, 0.2 + Math.sin(t * 2.4 + i * 2.1) * 0.4)
      }
      arcs.forEach((a, i) => {
        a.rotation.z = Math.sin(t * 17 + i * 3) * 0.35
        a.visible = Math.sin(t * 9 + i * 2) > -0.4
      })
      const n = fuseCount()
      if (n === shown) return
      shown = n
      if (tag) {
        st.live.remove(tag)
        tag.material.map.dispose()
        tag.material.dispose()
      }
      tag = label(`Fuse Machine\n${n}/3`, 1.7, { color: '#e08aff', outline: '#2a0f4a' })
      tag.position.set(0, 5.2, 0.2)
      st.live.add(tag)
    },
  }
}

// Builds the stalls and their prompts. Call update(dt, announce) each frame; announce(potion) is
// told when a legendary or mythic potion is in a new stock.
export function createStalls(scene) {
  const stalls = [eggStall(scene), crewStall(scene), fuseStall(scene), merchantStall(scene), upgradeStall(scene)]
  const points = stalls.flatMap((s) => s.points)
  let near = null
  let shown = null

  const prompt = button('ms-prompt ms-hide', '<span class="ms-key">E</span><span class="ms-ptext"><small></small><span></span></span>', () => near?.open(near.at))
  document.body.append(prompt)
  const small = prompt.querySelector('small')
  const text = prompt.querySelector('.ms-ptext span')

  onKey('KeyE', () => {
    // An open window closes first; otherwise the stall in front opens.
    for (const w of [upgradesWindow, rebirthShopWindow, merchantWindow, fuseWindow]) {
      if (w.isOpen) {
        w.close()
        return true
      }
    }
    if (!near || modal.current) return false
    near.open(near.at)
    return true
  })

  let t = 0
  let second = 0
  let announced = -1
  return {
    update(dt, announce) {
      t += dt
      second -= dt
      const tick = second <= 0
      if (tick) second = 1
      for (const s of stalls) {
        s.update(t, tick, (best) => {
          const w = prog.stockWindow()
          if (!best || w === announced || (best.rarity !== 'legendary' && best.rarity !== 'mythic') || modal.current) return
          announced = w
          announce?.(best)
        })
      }
      const p = player.position
      let best = null
      let dist = STALLS.promptRange
      for (const point of points) {
        const d = Math.hypot(p.x - point.at.x, p.z - point.at.z)
        if (d < dist) {
          dist = d
          best = point
        }
      }
      near = best
      const show = modal.current ? null : best
      if (show !== shown) {
        shown = show
        if (show) {
          small.textContent = show.title
          text.textContent = show.text
        }
        prompt.classList.toggle('ms-hide', !show)
      }
      updateWindows()
      updateMerchant()
    },
  }
}
