// The Egg Shop and the Crew Shop: their own 3D scene (a row of booths on a dock over the sea,
// one per egg / chest) drawn instead of the world while open, with the odds bubble, arrows /
// swipe / dots to browse, x1 / x3 / AUTO / AUTO-SELL, and the hatch / chest-opening animation.
// Everything is bought with money.
import {
  AmbientLight, BoxGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DirectionalLight, Group,
  HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera,
  PlaneGeometry, RepeatWrapping, Scene, SphereGeometry, SRGBColorSpace, TorusGeometry,
} from 'three'
import { CHESTS, EGGS, SUMMON, VARIANTS } from '../config.js'
import { bake } from '../bake.js'
import { fontReady } from '../propkit.js'
import { paintStudDeck } from '../textures.js'
import { buildChest, buildCrew, buildEgg, buildPet, mat, unitIcon } from '../creatures.js'
import { sfx } from '../fishing/audio.js'
import { ICONS } from '../fishing/icons.js'
import { RARITIES, formatMoney } from '../fishing/items.js'
import { getMoney, onEconomy } from '../economy.js'
import * as prog from '../progression.js'
import * as bloxity from '../bloxity.js'
import { onKey } from '../input.js'
import { player } from '../player.js'
import { modal } from './modal.js'
import { powerText } from './inventory.js'
import { button, el, replay } from './dom.js'
import './showroom.css'

const SHOPS = {
  egg: { kind: 'pet', title: 'EGG SHOP', counter: 'PETS', list: EGGS },
  chest: { kind: 'crew', title: 'CREW SHOP', counter: 'CREW', list: CHESTS },
}
const SPACING = 13
const FOV = 38

// --- The scene -------------------------------------------------------------------------------
function box(g, w, h, d, material, x, y, z) {
  const m = new Mesh(new BoxGeometry(w, h, d), material)
  m.position.set(x, y, z)
  g.add(m)
  return m
}

function paintSky() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 1024
  const x = c.getContext('2d')
  const grad = x.createLinearGradient(0, 0, 0, 1024)
  grad.addColorStop(0, '#0a6cf0')
  grad.addColorStop(0.38, '#3fb4ff')
  grad.addColorStop(0.52, '#d8f4ff')
  grad.addColorStop(1, '#bfeaff')
  x.fillStyle = grad
  x.fillRect(0, 0, 1024, 1024)
  // Puffy clouds from stacked soft circles.
  let seed = 7
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (const [cx, cy, r, n] of [[90, 260, 90, 26], [940, 200, 120, 34], [860, 420, 80, 22], [200, 460, 60, 18], [520, 500, 50, 14]]) {
    for (let i = 0; i < n; i++) {
      const px = cx + (rand() - 0.5) * r * 3
      const py = cy + (rand() - 0.5) * r
      const pr = r * (0.3 + rand() * 0.5)
      const g = x.createRadialGradient(px, py, 0, px, py, pr)
      g.addColorStop(0, 'rgba(255,255,255,0.95)')
      g.addColorStop(0.7, 'rgba(255,248,250,0.7)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      x.fillStyle = g
      x.fillRect(px - pr, py - pr, pr * 2, pr * 2)
    }
  }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

function signTexture(text, bg, fg) {
  const c = document.createElement('canvas')
  c.width = 768
  c.height = 160
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  const draw = () => {
    const x = c.getContext('2d')
    x.fillStyle = bg
    x.fillRect(0, 0, 768, 160)
    x.strokeStyle = 'rgba(255,255,255,0.85)'
    x.lineWidth = 10
    x.strokeRect(6, 6, 756, 148)
    let size = 92
    do x.font = `700 ${size}px Fredoka, "Arial Black", sans-serif`
    while (x.measureText(text).width > 710 && (size -= 4) > 40)
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.lineJoin = 'round'
    x.lineWidth = 18
    x.strokeStyle = '#14141c'
    x.strokeText(text, 384, 86)
    x.fillStyle = fg
    x.fillText(text, 384, 86)
    t.needsUpdate = true
  }
  draw()
  fontReady.then(draw)
  return t
}

// One booth (static parts baked) + its egg or chest, which stays live for the animation.
function buildBooth(shop, item) {
  const L = item.look
  const root = new Group()
  const parts = new Group()
  const wood = mat(L.wood, { roughness: 0.8 })
  const wall = mat(L.wall, { roughness: 0.75 })
  const roof = mat(L.roof)
  const trim = mat(L.trim)

  box(parts, 9, 0.36, 5.4, mat(L.trim, { roughness: 0.85 }), 0, 0.18, 0)
  for (let i = -4; i <= 4; i++) box(parts, 0.5, 0.1, 0.3, trim, i, 0.4, 2.6)
  for (const sx of [-1, 1]) for (const sz of [-1.9, 1.5]) box(parts, 0.42, 5, 0.42, wood, sx * 3.9, 2.8, sz)
  box(parts, 7.6, 3.2, 0.25, wall, 0, 2.3, -2.1)

  if (shop === 'egg') {
    // Striped awning with a scalloped edge, a counter along the back.
    const n = 9
    for (let i = 0; i < n; i++) {
      const x = -4.2 + i * 1.05
      const m = i % 2 ? trim : roof
      box(parts, 1.05, 0.24, 4.6, m, x, 5.65, -0.1).rotation.x = 0.16
      const scallop = new Mesh(new CylinderGeometry(0.52, 0.52, 0.22, 18, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), m)
      scallop.position.set(x, 5.2, 2.2)
      parts.add(scallop)
    }
    box(parts, 7.2, 1.7, 1, mat(L.wall), 0, 1.2, -1.2)
    box(parts, 7.5, 0.22, 1.2, trim, 0, 2.15, -1.2)
    // Pedestal.
    const ped = new Mesh(new CylinderGeometry(0.62, 0.75, 1.1, 24), mat('#fff3d6'))
    ped.position.set(0, 0.9, 1.5)
    parts.add(ped)
    const top = new Mesh(new CylinderGeometry(1.05, 0.9, 0.28, 24), mat('#ffd0dc'))
    top.position.set(0, 1.55, 1.5)
    parts.add(top)
    // Little props: a themed ball stack either side.
    for (const [x, y, r] of [[-3, 0.8, 0.45], [-2.2, 0.66, 0.3], [3, 0.8, 0.45], [2.3, 0.62, 0.26]]) {
      const b = new Mesh(new SphereGeometry(r, 14, 10), x < 0 ? mat(L.shell) : mat(L.stripe))
      b.position.set(x, y, 1.6)
      parts.add(b)
    }
  } else {
    // Slanted plank roof, the crew's pictures on the back wall, crates and a lantern.
    for (let i = 0; i < 8; i++) box(parts, 1.18, 0.24, 5, roof, -4.15 + i * 1.185, 5.7, -0.1).rotation.x = 0.22
    box(parts, 9.8, 0.3, 0.3, trim, 0, 5.12, 2.35)
    box(parts, 5.4, 2.1, 0.12, mat('#f4efe2'), 0, 2.8, -1.92)
    for (let i = 0; i < 4; i++) {
      const crew = item.units[i]
      const x = -1.95 + i * 1.3
      box(parts, 0.5, 0.6, 0.06, mat(crew.shirt), x, 2.45, -1.84)
      box(parts, 0.36, 0.36, 0.06, mat('#ffcf9e'), x, 3.0, -1.84)
      box(parts, 0.46, 0.14, 0.08, mat(crew.hatColor), x, 3.24, -1.84)
    }
    box(parts, 4.4, 0.75, 2.2, mat(L.wood), 0, 0.74, 0.8)
    box(parts, 4.7, 0.2, 2.45, trim, 0, 1.2, 0.8)
    for (const [x, y, z, s] of [[-3.3, 0.85, 1.4, 0.95], [-3.1, 1.7, 1.3, 0.7], [-2.45, 0.7, 2, 0.65]]) {
      box(parts, s, s, s, mat('#d8a860'), x, y, z)
      box(parts, s + 0.04, s * 0.18, s + 0.04, mat('#a8784a'), x, y, z)
    }
    const barrel = new CylinderGeometry(0.46, 0.46, 1.1, 16)
    for (const [x, z] of [[3.2, 1.5], [3.45, 0.4]]) {
      const b = new Mesh(barrel, mat(L.band))
      b.position.set(x, 0.92, z)
      parts.add(b)
      const hoop = new Mesh(new TorusGeometry(0.47, 0.06, 6, 20), mat('#3a3f47'))
      hoop.rotation.x = Math.PI / 2
      hoop.position.set(x, 1.15, z)
      parts.add(hoop)
    }
    box(parts, 0.4, 0.55, 0.4, mat('#ffd56a', { emissive: '#ffb02e', emissiveIntensity: 1.1 }), 3.9, 3.6, 1.85)
  }

  // The name sign hung off the front of the roof.
  const face = new MeshBasicMaterial({ map: signTexture(item.name.toUpperCase(), L.sign, L.signText), toneMapped: false })
  const sign = new Mesh(new PlaneGeometry(5.8, 1.2), face)
  sign.position.set(0, shop === 'egg' ? 5.85 : 4.75, 2.62)
  root.add(sign)
  box(parts, 6.05, 1.42, 0.14, trim, 0, sign.position.y, 2.52)

  root.add(bake(parts))

  let hero
  let lid = null
  if (shop === 'egg') {
    hero = buildEgg(L)
    hero.position.set(0, 1.65, 1.5)
    hero.scale.setScalar(0.95)
  } else {
    const chest = buildChest(L)
    hero = chest.group
    lid = chest.lid
    hero.position.set(0, 1.3, 0.8)
    hero.scale.setScalar(1.1)
  }
  root.add(hero)
  return { root, hero, lid, baseY: hero.position.y }
}

const scenes = {}
function sceneFor(shop) {
  if (scenes[shop]) return scenes[shop]
  const scene = new Scene()
  scene.background = paintSky()
  scene.add(new AmbientLight('#ffffff', 0.55))
  scene.add(new HemisphereLight('#e4f2ff', '#d8b184', 0.9))
  const sun = new DirectionalLight('#fff4de', 1.7)
  sun.position.set(6, 14, 12)
  scene.add(sun)

  const list = SHOPS[shop].list
  const span = (list.length - 1) * SPACING
  const deckTex = new CanvasTexture(paintStudDeck(512, 8, 77, { wood: '#e8ac5c', snow: 0 }).color)
  deckTex.colorSpace = SRGBColorSpace
  deckTex.wrapS = deckTex.wrapT = RepeatWrapping
  deckTex.repeat.set((span + 80) / 5, 4.4)
  const deck = new Mesh(new BoxGeometry(span + 80, 1, 22), new MeshStandardMaterial({ map: deckTex, roughness: 0.8 }))
  deck.position.set(span / 2, -0.5, 4)
  scene.add(deck)
  const sea = new Mesh(new PlaneGeometry(span + 600, 400).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#35d8f4' }))
  sea.position.set(span / 2, -2.2, -190)
  scene.add(sea)
  const post = new CylinderGeometry(0.55, 0.6, 1.2, 12)
  const postMat = mat('#7a4f30')
  for (let x = -12; x <= span + 12; x += 7) {
    const p = new Mesh(post, postMat)
    p.position.set(x, 0.1, -6.8)
    scene.add(p)
  }
  const booths = list.map((item, i) => {
    const b = buildBooth(shop, item)
    b.root.position.x = i * SPACING
    scene.add(b.root)
    return b
  })

  // Reveal models + confetti.
  const stage = new Group()
  scene.add(stage)
  const confetti = new InstancedMesh(new BoxGeometry(0.2, 0.2, 0.05), new MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 90)
  const colors = ['#ff4f62', '#ffd23a', '#4fb8ff', '#7dea5c', '#c47bff', '#ffffff'].map((c) => new Color(c))
  for (let i = 0; i < confetti.count; i++) confetti.setColorAt(i, colors[i % colors.length])
  confetti.visible = false
  confetti.frustumCulled = false
  scene.add(confetti)
  const shine = new Mesh(new CircleGeometry(1.7, 40), new MeshBasicMaterial({ color: '#fff6b8', transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }))
  shine.visible = false
  scene.add(shine)
  return (scenes[shop] = { scene, booths, stage, confetti, shine })
}

// --- State + UI ---------------------------------------------------------------------------
const camera = new PerspectiveCamera(FOV, 1, 0.5, 900)
let shop = null // 'egg' | 'chest' while open
let index = { egg: 0, chest: 0 }
let ui = null
let camX = 0
let zoom = 0
let anim = null // { t, results, booth, shown, count }
let auto = false
let armed = false // the AUTO unlock waits for a second tap
const confettiBits = []
let confettiT = 99
const m4 = new Matrix4()

const info = () => SHOPS[shop]
const item = () => info().list[index[shop]]

function toast(text) {
  ui.toast.textContent = text
  replay(ui.toast, 'on')
}

function buildUi() {
  const root = el('div', 'sr')
  root.hidden = true
  const title = el('div', 'sr-title')
  const count = el('div', 'sr-count')
  const money = el('div', 'sr-money', `<i>${ICONS.cash}</i><span></span>`)
  const close = button('sr-close', '✕', () => closeShowroom())
  close.setAttribute('aria-label', 'Close')
  const top = el('div', 'sr-top')
  top.append(count, money, close)
  const odds = el('div', 'sr-odds')
  const prev = button('sr-arrow prev', '◀', () => go(-1))
  prev.setAttribute('aria-label', 'Previous')
  const next = button('sr-arrow next', '▶', () => go(1))
  next.setAttribute('aria-label', 'Next')
  const dots = el('div', 'sr-dots')
  const bar = el('div', 'sr-bar')
  const sell = button('sr-btn sell', '', () => {
    sfx.click()
    prog.cycleAutoSell(info().kind)
  })
  const x3 = button('sr-btn x3', '', () => buy(3))
  const x1 = button('sr-btn x1', '', () => buy(1))
  const autoBtn = button('sr-btn auto', '', () => toggleAuto())
  bar.append(sell, x3, x1, autoBtn)
  const reveal = el('div', 'sr-reveal')
  const cards = el('div', 'sr-cards')
  const hint = el('div', 'sr-hint', 'Tap to continue')
  reveal.append(cards, hint)
  const flash = el('div', 'sr-flash')
  const note = el('div', 'sr-toast')
  root.append(title, top, odds, prev, next, dots, bar, reveal, flash, note)
  document.body.append(root)

  // Swipe to browse; a tap during the reveal skips on.
  let downX = null
  root.addEventListener('pointerdown', (e) => {
    downX = e.target.closest('button') ? null : e.clientX
  })
  root.addEventListener('pointerup', (e) => {
    if (e.target.closest('button')) return
    if (anim) return skip()
    if (downX !== null && Math.abs(e.clientX - downX) > 45) go(e.clientX < downX ? 1 : -1)
    downX = null
  })
  bloxity.onReservedAreas((areas) => {
    let left = 0
    for (const a of areas) if (a.left < 120) left = Math.max(left, a.top + a.height)
    root.style.setProperty('--res-left', `${left}px`)
  })
  onEconomy((reason) => {
    if (shop && reason !== 'init') refreshHud()
  })
  ui = { root, title, count, money: money.lastChild, odds, prev, next, dots, bar, sell, x3, x1, autoBtn, reveal, cards, flash, toast: note }
}

function refreshHud() {
  const s = info()
  ui.count.textContent = `${s.counter} ${prog.owned(s.kind).length} / ${SUMMON.storage}`
  ui.money.textContent = formatMoney(getMoney())
  const level = prog.autoSellLevel(s.kind)
  ui.sell.innerHTML = `<b>AUTO-SELL</b><small>${level ? `≤ ${SUMMON.autoSell[level]}` : 'OFF'}</small>`
  ui.sell.classList.toggle('on', level > 0)
  for (const [btn, n] of [[ui.x1, 1], [ui.x3, 3]]) {
    const price = prog.openPrice(s.kind, index[shop], n)
    const html = `<b>x${n}</b><small class="${getMoney() < price ? 'poor' : ''}"><i>${ICONS.cash}</i>${formatMoney(price)}</small>`
    if (btn.dataset.html !== html) {
      btn.innerHTML = html
      btn.dataset.html = html
    }
  }
  const autoHtml = auto
    ? '<b>STOP</b><small>auto on</small>'
    : prog.autoUnlocked()
      ? '<b>AUTO</b><small>x1 repeat</small>'
      : `<b>${armed ? 'BUY?' : 'AUTO'}</b><small class="${getMoney() < SUMMON.autoPrice ? 'poor' : ''}"><i>${ICONS.cash}</i>${formatMoney(SUMMON.autoPrice)}</small>`
  if (ui.autoBtn.dataset.html !== autoHtml) {
    ui.autoBtn.innerHTML = autoHtml
    ui.autoBtn.dataset.html = autoHtml
  }
  ui.autoBtn.classList.toggle('on', auto)
  ui.autoBtn.classList.toggle('locked', !prog.autoUnlocked())
}

function refreshItem() {
  const s = info()
  const it = item()
  ui.odds.innerHTML = `<div class="sr-cols">${it.units
    .map((u, i) => {
      const r = RARITIES[u.rarity]
      const known = prog.seen(s.kind, u.id)
      return `<div class="sr-col" style="--rc:${r.color};--rd:${r.dark}"><b>${it.odds[i]}%</b><img class="${known ? '' : 'shadow'}" alt="${known ? u.name : 'Not found yet'}" src="${unitIcon(s.kind, u)}"><span>${r.label}</span></div>`
    })
    .join('')}</div><small>Every result: ${VARIANTS[1].label} ${VARIANTS[1].chance * 100}%, ${VARIANTS[2].label} ${VARIANTS[2].chance * 100}%.</small>`
  ;[...ui.dots.children].forEach((d, i) => d.classList.toggle('on', i === index[shop]))
  ui.prev.hidden = index[shop] === 0
  ui.next.hidden = index[shop] === s.list.length - 1
  refreshHud()
}

function go(d) {
  setIndex(index[shop] + d)
}
function setIndex(i) {
  if (anim || !shop) return
  const next = Math.max(0, Math.min(info().list.length - 1, i))
  if (next === index[shop]) return
  index[shop] = next
  stopAuto()
  armed = false
  sfx.click()
  refreshItem()
}

function stopAuto() {
  if (!auto) return
  auto = false
  if (shop) refreshHud()
}
function toggleAuto() {
  if (auto) {
    sfx.click()
    stopAuto()
    return
  }
  if (!prog.autoUnlocked()) {
    if (getMoney() < SUMMON.autoPrice) {
      sfx.error()
      return toast(`AUTO costs ${formatMoney(SUMMON.autoPrice)}`)
    }
    if (!armed) {
      armed = true
      sfx.click()
      return refreshHud()
    }
    armed = false
    prog.unlockAuto()
    sfx.coins(10)
    toast('AUTO unlocked!')
    return refreshHud()
  }
  if (anim) return
  auto = true
  if (!buy(1)) auto = false
  refreshHud()
}

// Buys and starts the opening animation; false when it can't.
function buy(count) {
  if (anim) return false
  const s = info()
  const res = prog.open(s.kind, index[shop], count)
  if (res.error) {
    sfx.error()
    toast(res.error === 'full' ? `Your ${s.counter.toLowerCase()} storage is full!` : 'Not enough money!')
    replay(count > 1 ? ui.x3 : ui.x1, 'shake')
    return false
  }
  armed = false
  sfx.coins(5)
  anim = { t: 0, results: res.results, booth: scenes[shop].booths[index[shop]], shown: false }
  ui.root.classList.add('opening')
  ui.reveal.classList.remove('on')
  return true
}

function resetBooth(booth) {
  booth.hero.visible = true
  booth.hero.rotation.set(0, 0, 0)
  booth.hero.position.y = booth.baseY
  if (booth.lid) booth.lid.rotation.x = 0
}

function showResults() {
  const s = info()
  const sc = scenes[shop]
  const { results, booth } = anim
  anim.shown = true
  anim.t = 0
  ui.flash.classList.remove('on')
  replay(ui.flash, 'on')
  const best = Math.max(...results.map((r) => RARITIES[r.def.rarity].tier))
  sfx.win(best)
  if (shop === 'egg') booth.hero.visible = false
  const x0 = booth.root.position.x
  sc.stage.clear()
  const gap = results.length > 1 ? Math.min(2.6, 5.4 * Math.min(1, camera.aspect)) : 0
  results.forEach((r, i) => {
    const model = (s.kind === 'pet' ? buildPet : buildCrew)(r.def, r.variant)
    model.position.set(x0 + (i - (results.length - 1) / 2) * gap, 2.2, 4.4)
    model.userData.size = s.kind === 'pet' ? 1.5 : 1.05
    model.scale.setScalar(0.01)
    sc.stage.add(model)
  })
  sc.shine.position.set(x0, 3.3, 3.2)
  sc.shine.visible = true
  confettiBits.length = 0
  for (let i = 0; i < sc.confetti.count; i++) {
    const a = Math.random() * Math.PI * 2
    const v = 2 + Math.random() * 6
    confettiBits.push({ x: x0, y: 3.4, z: 4, vx: Math.cos(a) * v, vy: 3 + Math.random() * 7, vz: Math.sin(a) * v * 0.4, spin: Math.random() * 10 })
  }
  confettiT = 0
  sc.confetti.visible = true

  ui.cards.innerHTML = ''
  for (const r of results) {
    const rar = RARITIES[r.def.rarity]
    const card = el('div', `sr-card v${r.variant}`)
    card.style.setProperty('--rc', rar.color)
    card.style.setProperty('--rd', rar.dark)
    const name = [VARIANTS[r.variant].label, r.def.name].filter(Boolean).join(' ')
    card.append(
      el('b', '', name),
      el('span', '', rar.label),
      el('small', '', r.sold ? `SOLD ${formatMoney(r.sold)}` : powerText(s.kind, r.unit)),
    )
    if (r.isNew) card.append(el('em', '', 'NEW!'))
    ui.cards.append(card)
  }
  ui.reveal.classList.add('on')
  refreshItem()
}

// Ends the opening (tap), or hurries the shaking along.
function skip() {
  if (!anim) return
  if (!anim.shown) {
    if (anim.t > 0.15) showResults()
    return
  }
  if (anim.t < 0.35) return
  stopAuto()
  finish()
}

function finish() {
  const sc = scenes[shop]
  resetBooth(anim.booth)
  sc.stage.clear()
  sc.shine.visible = false
  sc.confetti.visible = false
  anim = null
  ui.reveal.classList.remove('on')
  ui.root.classList.remove('opening')
}

export const isShowroomOpen = () => !!shop

export function openShowroom(which) {
  if (shop || modal.current) return
  if (!ui) buildUi()
  shop = which
  modal.current = 'showroom'
  const sc = sceneFor(shop)
  ui.title.textContent = info().title
  ui.dots.textContent = ''
  info().list.forEach((it, i) => {
    const d = button('sr-dot', '', () => setIndex(i))
    d.setAttribute('aria-label', it.name)
    ui.dots.append(d)
  })
  camX = index[shop] * SPACING
  zoom = 0
  auto = false
  armed = false
  sc.booths.forEach(resetBooth)
  ui.root.hidden = false
  document.body.classList.add('showroom')
  document.exitPointerLock?.()
  player.locked = true
  refreshItem()
  sfx.whoosh()
}

export function closeShowroom() {
  if (!shop) return
  if (anim) finish()
  shop = null
  auto = false
  modal.current = null
  ui.root.hidden = true
  document.body.classList.remove('showroom')
  player.locked = false
  sfx.pop()
}

export function updateShowroom(dt, time) {
  if (!shop) return
  const sc = scenes[shop]
  const x = index[shop] * SPACING
  camX += (x - camX) * (1 - Math.exp(-9 * dt))
  zoom += ((anim?.shown ? 1 : 0) - zoom) * (1 - Math.exp(-6 * dt))

  sc.booths.forEach((b, i) => {
    if (anim && b === anim.booth) return
    b.hero.position.y = b.baseY + (shop === 'egg' ? 0.08 + Math.sin(time * 2 + i) * 0.08 : 0)
    b.hero.rotation.y = shop === 'egg' ? Math.sin(time * 0.7 + i) * 0.5 : 0
  })

  if (anim) {
    anim.t += dt
    const b = anim.booth
    if (!anim.shown) {
      const k = Math.min(1, anim.t / 1.15)
      b.hero.rotation.z = Math.sin(anim.t * (14 + k * 24)) * 0.22 * k
      b.hero.position.y = b.baseY + Math.abs(Math.sin(anim.t * 12)) * 0.22 * k
      if (b.lid) b.lid.rotation.x = -Math.max(0, k - 0.75) * 0.4
      if (k >= 1) showResults()
    } else {
      b.hero.rotation.z *= 0.85
      if (b.lid) b.lid.rotation.x += (-1.9 - b.lid.rotation.x) * (1 - Math.exp(-14 * dt))
      const t = Math.min(1, anim.t / 0.5)
      const pop = 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2)
      sc.stage.children.forEach((m, i) => {
        m.scale.setScalar(Math.max(0.01, pop) * m.userData.size)
        m.position.y = 2.2 + Math.sin(time * 3 + i) * 0.12
        m.rotation.y = Math.sin(time * 1.4 + i) * 0.45
      })
      sc.shine.scale.setScalar(t * (1 + Math.sin(time * 5) * 0.06))
      if (auto && anim.t > 1.5) {
        finish()
        if (!buy(1)) stopAuto()
      }
    }
  }

  if (sc.confetti.visible) {
    confettiT += dt
    confettiBits.forEach((p, i) => {
      p.vy -= 12 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      m4.makeRotationZ(p.spin + confettiT * p.spin)
      m4.setPosition(p.x, p.y, p.z)
      sc.confetti.setMatrixAt(i, m4)
    })
    sc.confetti.instanceMatrix.needsUpdate = true
    if (confettiT > 2) sc.confetti.visible = false
  }

  // Frame one booth (and a peek of the next) on any screen shape.
  const aspect = window.innerWidth / window.innerHeight
  const short = window.innerHeight < 500
  const visH = Math.max(short ? 17.5 : 15.5, 10.6 / aspect)
  const dist = (visH / 2 / Math.tan((FOV * Math.PI) / 360)) * (1 - zoom * 0.22)
  const centre = visH * (aspect < 1 ? 0.27 : short ? 0.27 : 0.32)
  const lookY = centre + (3 - centre) * zoom * 0.6
  camera.aspect = aspect
  camera.updateProjectionMatrix()
  camera.position.set(camX, lookY + dist * 0.07, dist)
  camera.lookAt(camX, lookY, 0)
}

export function renderShowroom(renderer) {
  renderer.render(scenes[shop].scene, camera)
}

onKey('ArrowLeft', () => shop && go(-1))
onKey('ArrowRight', () => shop && go(1))
onKey('KeyA', () => shop && go(-1))
onKey('KeyD', () => shop && go(1))
onKey('KeyE', () => {
  if (!shop) return false
  closeShowroom()
  return true
})
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') closeShowroom()
})
