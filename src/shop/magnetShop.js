import { AmbientLight, DirectionalLight, Group, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer } from 'three'
import { MAGNETS } from '../config.js'
import { onKey } from '../input.js'
import { player } from '../player.js'
import { ICONS } from '../fishing/icons.js'
import { sfx } from '../fishing/audio.js'
import { buyMagnet, equipMagnet, equippedMagnet, getMoney, getRebirths, magnetBlocker, onEconomy, ownsMagnet } from '../economy.js'
import { buildMagnet } from './magnetModels.js'
import { buildMagnetStall } from './magnetStall.js'
import { modal } from './modal.js'
import './shop.css'

// The Magnet shop: the stall in the middle of the plaza, its "View Magnets"
// prompt (E, or tap it) and the MAGNETS window: every magnet with its luck and
// strength, bought with money (never premium currency), some locked behind
// rebirths. A 3D preview on the side shows the selected magnet and how it
// compares to the equipped one.

const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc']
export function formatBig(n, digits = 2) {
  if (!Number.isFinite(n)) return '∞'
  if (n < 1000) return Number.isInteger(n) ? String(n) : n.toFixed(digits)
  const k = Math.min(SUFFIX.length - 1, Math.floor(Math.log10(n) / 3))
  const v = n / 10 ** (k * 3)
  return `${parseFloat(v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2))}${SUFFIX[k]}`
}
const money = (n) => `$${formatBig(n)}`
const luck = (n) => (n < 1000 ? `${n.toFixed(2)}x` : `${formatBig(n)}x`)
const kg = (n) => `${formatBig(n)} KG`

// --- Offscreen magnet renderer (icons + live preview) --------------------------
let r3 = null
function renderer3d() {
  if (r3) return r3
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.outputColorSpace = SRGBColorSpace
  renderer.setPixelRatio(1)
  const scene = new Scene()
  scene.add(new AmbientLight('#ffffff', 1.4))
  const sun = new DirectionalLight('#ffffff', 2.2)
  sun.position.set(2, 4, 3)
  scene.add(sun)
  const rim = new DirectionalLight('#9fd0ff', 1.0)
  rim.position.set(-3, 1, -2)
  scene.add(rim)
  const camera = new PerspectiveCamera(30, 1, 0.1, 50)
  camera.position.set(0, 1.2, 5)
  camera.lookAt(0, 0.85, 0)
  const holder = new Group()
  scene.add(holder)
  const models = new Map()
  const model = (m) => {
    let g = models.get(m.id)
    if (!g) models.set(m.id, (g = buildMagnet(m.look)))
    return g
  }
  r3 = {
    renderer,
    show(m, yaw) {
      holder.clear()
      const g = model(m)
      g.rotation.y = yaw
      holder.add(g)
    },
    draw(w, h) {
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.render(scene, camera)
    },
  }
  return r3
}

const icons = new Map()
function iconFor(m) {
  let url = icons.get(m.id)
  if (url) return url
  try {
    const r = renderer3d()
    r.show(m, 0.45)
    r.draw(160, 160)
    url = r.renderer.domElement.toDataURL('image/png')
  } catch {
    url = ''
  }
  icons.set(m.id, url)
  return url
}

// --- DOM --------------------------------------------------------------------------
function el(tag, cls, html) {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (html != null) e.innerHTML = html
  return e
}

let root = null
let list = null
let rows = []
let selected = null
let isOpen = false
let preview = null
let pctx = null
let previewYaw = 0
let moneyEl = null
let openedAtStall = false

function buttonState(m) {
  const eq = equippedMagnet().id === m.id
  if (eq) return { text: 'EQUIPPED', cls: 'ms-btn-equipped' }
  if (ownsMagnet(m.id)) return { text: 'EQUIP', cls: 'ms-btn-equip' }
  const why = magnetBlocker(m.id)
  if (why === 'rebirth') return { text: `REBIRTH ${m.rebirth}`, cls: 'ms-btn-locked' }
  if (why === 'money') return { text: 'BUY', cls: 'ms-btn-poor' }
  return { text: 'BUY', cls: 'ms-btn-buy' }
}

function act(m) {
  if (ownsMagnet(m.id)) {
    if (equipMagnet(m.id)) sfx.click?.()
    return
  }
  const why = buyMagnet(m.id)
  if (!why) {
    sfx.coins?.(8)
    flash(m.id, 'ms-bought')
    return
  }
  sfx.error?.()
  flash(m.id, 'ms-shake')
}

function flash(id, cls) {
  const row = rows.find((r) => r.m.id === id)
  for (const node of [row?.el, root?.querySelector('.ms-action')]) {
    if (!node) continue
    node.classList.remove(cls)
    void node.offsetWidth
    node.classList.add(cls)
  }
}

function buildRow(m) {
  const row = el('div', 'ms-row')
  const icon = el('div', 'ms-icon')
  const img = el('img')
  img.alt = ''
  img.draggable = false
  icon.append(img, el('span', 'ms-num', `#${m.index}`), el('span', 'ms-lock', '🔒'))
  const info = el('div', 'ms-info')
  info.append(
    el('div', 'ms-name', m.name),
    el('div', 'ms-stats', `<span class="ms-luck"><i>${ICONS.clover}</i>${luck(m.luck)} Luck</span><span class="ms-kg"><i>${ICONS.weight}</i>${kg(m.strength)}</span>`),
  )
  const side = el('div', 'ms-side')
  const price = el('div', 'ms-price')
  const btn = el('button', 'ms-btn')
  btn.type = 'button'
  side.append(price, btn)
  row.append(icon, info, side)
  row.addEventListener('click', (e) => {
    if (e.target.closest('.ms-btn')) return
    select(m)
  })
  btn.addEventListener('click', (e) => {
    e.stopPropagation()
    select(m)
    act(m)
  })
  return { m, el: row, img, price, btn, iconDone: false }
}

function refreshRow(r) {
  const { m } = r
  const owned = ownsMagnet(m.id)
  const eq = equippedMagnet().id === m.id
  const s = buttonState(m)
  r.btn.textContent = s.text
  r.btn.className = `ms-btn ${s.cls}`
  r.el.classList.toggle('ms-is-equipped', eq)
  r.el.classList.toggle('ms-is-locked', !owned && getRebirths() < m.rebirth)
  r.el.classList.toggle('ms-is-selected', selected === m)
  if (owned) r.price.innerHTML = eq ? '<span class="ms-tag">EQUIPPED</span>' : ''
  else {
    const poor = getMoney() < m.price
    const p = m.price === 0 ? 'FREE' : money(m.price)
    r.price.innerHTML = `<span class="${poor ? 'ms-poor' : 'ms-cash'}">${p}</span>${m.rebirth ? `<span class="ms-reb"> • Rebirth ${m.rebirth}</span>` : ''}`
  }
}

function refreshPreview() {
  if (!root || !selected) return
  const m = selected
  const cur = equippedMagnet()
  root.querySelector('.ms-pv-name').textContent = m.name
  const same = cur.id === m.id
  const arrow = (a, b, f) => (same ? `<b>${f(a)}</b>` : `<b>${f(a)}</b><em>➜</em><b class="${b >= a ? 'ms-up' : 'ms-down'}">${f(b)}</b>`)
  root.querySelector('.ms-pv-stats').innerHTML =
    `<div><span>Luck</span>${arrow(cur.luck, m.luck, luck)}</div>` + `<div><span>Strength</span>${arrow(cur.strength, m.strength, kg)}</div>`
  const s = buttonState(m)
  const btn = root.querySelector('.ms-action')
  const locked = s.cls === 'ms-btn-locked'
  btn.className = `ms-action ${s.cls}`
  btn.innerHTML = s.cls === 'ms-btn-equipped' ? '✔ EQUIPPED' : locked ? `🔒 ${s.text}` : s.text === 'BUY' ? `BUY ${m.price ? money(m.price) : 'FREE'}` : s.text
}

function refresh() {
  if (!root) return
  if (moneyEl) moneyEl.textContent = money(getMoney())
  for (const r of rows) refreshRow(r)
  refreshPreview()
}

function select(m) {
  selected = m
  previewYaw = 0.5
  refresh()
}

function build() {
  root = el('div', 'ms-root')
  root.hidden = true
  const win = el('div', 'ms-win')
  const head = el('div', 'ms-head')
  head.append(el('i', 'ms-head-icon', ICONS.magnet), el('div', 'ms-title', 'MAGNETS'))
  const wallet = el('div', 'ms-wallet', `<i>${ICONS.cash}</i>`)
  moneyEl = el('span', '', '$0')
  wallet.append(moneyEl)
  const close = el('button', 'ms-close', '✕')
  close.type = 'button'
  close.setAttribute('aria-label', 'Close')
  close.addEventListener('click', closeMagnetShop)
  head.append(wallet, close)

  const body = el('div', 'ms-body')
  list = el('div', 'ms-list')
  rows = MAGNETS.list.map(buildRow)
  for (const r of rows) list.append(r.el)

  const pv = el('div', 'ms-pv')
  pv.append(el('div', 'ms-pv-name'))
  preview = el('canvas', 'ms-pv-canvas')
  pctx = preview.getContext('2d')
  pv.append(preview, el('div', 'ms-pv-stats'))
  const action = el('button', 'ms-action')
  action.type = 'button'
  action.addEventListener('click', () => selected && act(selected))
  pv.append(action)

  body.append(pv, list)
  win.append(head, body)
  root.append(win)
  root.addEventListener('pointerdown', (e) => {
    if (e.target === root) closeMagnetShop()
  })
  document.body.append(root)
  onEconomy(refresh)

  // Icons are rendered as rows scroll into view (38 renders at once would hitch).
  const io = new IntersectionObserver(
    (entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue
        const r = rows.find((x) => x.el === en.target)
        if (r && !r.iconDone) {
          r.iconDone = true
          r.img.src = iconFor(r.m)
          io.unobserve(r.el)
        }
      }
    },
    { root: list, rootMargin: '200px' },
  )
  for (const r of rows) io.observe(r.el)
}

export function openMagnetShop() {
  if (isOpen || modal.current) return
  if (!root) build()
  isOpen = true
  modal.current = 'magnets'
  openedAtStall = near // opened from the HUD elsewhere: walking never closes it
  root.hidden = false
  document.exitPointerLock?.()
  selected = equippedMagnet()
  previewYaw = 0.5
  refresh()
  const row = rows.find((r) => r.m === selected)
  row?.el.scrollIntoView({ block: 'nearest' })
  sfx.pop?.()
  promptEl?.classList.add('ms-hide')
}

export function closeMagnetShop() {
  if (!isOpen) return
  isOpen = false
  modal.current = null
  root.hidden = true
  promptEl?.classList.toggle('ms-hide', !near)
}
export const isMagnetShopOpen = () => isOpen

function drawPreview(dt) {
  if (!preview || !selected) return
  const w = Math.max(64, Math.round(preview.clientWidth))
  const h = Math.max(64, Math.round(preview.clientHeight))
  if (preview.width !== w || preview.height !== h) {
    preview.width = w
    preview.height = h
  }
  previewYaw += dt * MAGNETS.previewSpin
  const r = renderer3d()
  r.show(selected, previewYaw)
  r.draw(w, h)
  pctx.clearRect(0, 0, w, h)
  pctx.drawImage(r.renderer.domElement, 0, 0, w, h)
}

// --- The stall + its prompt ----------------------------------------------------------
let stall = null
let promptEl = null
let near = false

function buildPrompt() {
  promptEl = el('button', 'ms-prompt ms-hide')
  promptEl.type = 'button'
  promptEl.innerHTML = '<span class="ms-key">E</span><span class="ms-ptext"><small>MAGNET SHOP</small>View Magnets</span>'
  promptEl.addEventListener('click', openMagnetShop)
  document.body.append(promptEl)
}

// Builds the stall in the plaza's centre and wires E / the prompt. Call update(dt) each frame.
export function createMagnetShop(scene) {
  stall = buildMagnetStall(scene)
  buildPrompt()
  onKey('KeyE', () => {
    if (isOpen) closeMagnetShop()
    else if (near && !modal.current) openMagnetShop()
    else return false
    return true
  })
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && isOpen) closeMagnetShop()
  })
  return {
    update(dt) {
      stall.update(dt)
      const p = player.position
      const d = Math.hypot(p.x - stall.front.x, p.z - stall.front.z)
      const range = MAGNETS.stall.promptRange
      const nowNear = d < range
      if (nowNear !== near) {
        near = nowNear
        promptEl.classList.toggle('ms-hide', !near || isOpen)
      }
      if (isOpen && openedAtStall && d > range * 1.8) closeMagnetShop() // walked away
      if (isOpen) drawPreview(dt)
    },
  }
}
