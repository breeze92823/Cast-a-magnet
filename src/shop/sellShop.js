import { SELL } from '../config.js'
import { onKey } from '../input.js'
import { player } from '../player.js'
import { ICONS } from '../fishing/icons.js'
import { sfx } from '../fishing/audio.js'
import { thumbnail } from '../fishing/hud.js'
import { RARITIES, formatKg, formatMoney } from '../fishing/items.js'
import { getBag, onBag, sellItems, toggleFavorite } from '../fishing/save.js'
import { marketNow, payout } from '../market.js'
import { payoutMult } from '../progression.js'
import { modal } from './modal.js'
import { buildSellStall } from './sellStall.js'
import './shop.css'
import './sell.css'

// The Sell shop: the stall on the plaza, its "Sell Treasure" prompt (E, or tap
// it) and the SELL window: the market multiplier (market.js), the bag's
// treasure to pick from, and what the sale pays. Favorites are never sold.

const M = SELL.market

function el(tag, cls, html) {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (html != null) e.innerHTML = html
  return e
}

let root = null
let ui = null
let isOpen = false
let openedAtStall = false
let stall = null
let promptEl = null
let near = false
const selected = new Set() // bag uids
const cards = new Map() // uid -> element
const saleListeners = new Set()
let shownMarket = ''

// fn(total, count) after every sale (fishing.js: sparkles around the player).
export const onSale = (fn) => saleListeners.add(fn)

const sellable = () => getBag().filter((c) => !c.fav)
const valueOf = (items) => items.reduce((s, c) => s + c.value, 0)
const picked = () => sellable().filter((c) => selected.has(c.uid))

function buildCard(c) {
  const r = RARITIES[c.rarity]
  const card = el('div', 'sl-card')
  card.style.setProperty('--rc', r.color)
  card.style.setProperty('--rd', r.dark)
  const pick = el('button', 'sl-pick')
  pick.type = 'button'
  const img = new Image()
  img.alt = ''
  img.draggable = false
  img.src = thumbnail(c.id, c.mutation)
  const name = el('span', 'sl-name')
  name.textContent = c.name
  pick.append(img, name, el('span', 'sl-kg', `${formatKg(c.kg)} KG`), el('span', 'sl-val', formatMoney(c.value)))
  pick.addEventListener('click', () => {
    if (c.fav) return sfx.error()
    if (!selected.delete(c.uid)) selected.add(c.uid)
    sfx.click()
    refresh()
  })
  const fav = el('button', 'sl-fav', '★')
  fav.type = 'button'
  fav.setAttribute('aria-label', 'Favorite')
  fav.addEventListener('click', () => {
    selected.delete(c.uid)
    sfx.pop()
    toggleFavorite(c.uid) // onBag refreshes
  })
  card.append(pick, fav)
  return card
}

function refreshGrid() {
  const bag = getBag()
  const live = new Set(bag.map((c) => c.uid))
  for (const [uid, node] of cards) {
    if (live.has(uid)) continue
    node.remove()
    cards.delete(uid)
    selected.delete(uid)
  }
  // Newest first; existing cards stay put (no scroll jumps).
  let prev = null
  for (let i = bag.length - 1; i >= 0; i--) {
    const c = bag[i]
    let node = cards.get(c.uid)
    if (!node) cards.set(c.uid, (node = buildCard(c)))
    const at = prev ? prev.nextSibling : ui.grid.firstChild
    if (node !== at) ui.grid.insertBefore(node, at)
    prev = node
    node.classList.toggle('sl-on', selected.has(c.uid))
    node.classList.toggle('sl-is-fav', !!c.fav)
    node.firstChild.setAttribute('aria-pressed', String(selected.has(c.uid)))
    node.lastChild.setAttribute('aria-pressed', String(!!c.fav))
  }
  ui.empty.hidden = bag.length > 0
  ui.grid.hidden = bag.length === 0
}

// Redraws the market panel when the multiplier or the countdown changes; true on a new multiplier.
function refreshMarket() {
  const { mult, left } = marketNow()
  const secs = Math.max(1, Math.ceil(left))
  const key = `${mult}|${secs}`
  if (key === shownMarket) return false
  const multChanged = !shownMarket.startsWith(`${mult}|`)
  shownMarket = key
  const mood = mult < M.dip ? 'dip' : mult > M.boom ? 'boom' : 'steady'
  ui.market.dataset.mood = mood
  ui.mood.textContent = mood.toUpperCase()
  ui.trend.textContent = mood === 'boom' ? '↗' : mood === 'dip' ? '↘' : '→'
  ui.mult.textContent = `${mult.toFixed(2)}x ${mult >= 1 ? '▲' : '▼'}`
  ui.mark.style.left = `${((mult - M.min) / (M.max - M.min)) * 100}%`
  ui.left.textContent = `Changes in ${secs}s`
  return multChanged
}

function refreshSummary() {
  const { mult } = marketNow()
  const pick = picked()
  const all = sellable()
  const items = pick.length ? pick : all
  const value = valueOf(items)
  ui.count.textContent = pick.length ? `Selected: ${pick.length}` : `All unlocked: ${all.length}`
  ui.value.textContent = formatMoney(value)
  ui.rate.textContent = `× ${mult.toFixed(2)}`
  ui.rate.className = `sl-rate ${mult >= 1 ? 'sl-up' : 'sl-down'}`
  ui.get.textContent = formatMoney(payout(value * payoutMult(), mult))
  ui.sellPicked.disabled = !pick.length
  ui.sellAll.disabled = !all.length
}

function refresh() {
  if (!root || !isOpen) return
  refreshGrid()
  refreshMarket()
  refreshSummary()
}

function sell(items) {
  if (!items.length) return
  const total = payout(valueOf(items) * payoutMult(), marketNow().mult)
  selected.clear()
  sellItems(
    items.map((c) => c.uid),
    total,
  )
  sfx.coins(Math.min(14, 4 + items.length))
  const pop = el('div', 'sl-pop', `+${formatMoney(total)}`)
  ui.side.append(pop)
  setTimeout(() => pop.remove(), 1100)
  for (const fn of saleListeners) fn(total, items.length)
}

function build() {
  root = el('div', 'ms-root')
  root.hidden = true
  const win = el('div', 'ms-win sl-win')
  const head = el('div', 'ms-head sl-head')
  head.append(el('i', 'ms-head-icon', ICONS.cash), el('div', 'ms-title', 'SELL'))
  const close = el('button', 'ms-close', '✕')
  close.type = 'button'
  close.setAttribute('aria-label', 'Close')
  close.addEventListener('click', closeSellShop)
  head.append(close)

  const body = el('div', 'sl-body')
  const main = el('div', 'sl-main')
  const market = el(
    'div',
    'sl-market',
    `<div class="sl-mhead"><i class="sl-trend"></i>MARKET <b class="sl-mood"></b></div><div class="sl-mult"></div>
     <div class="sl-bar"><span class="sl-mark"></span></div><div class="sl-left"></div>`,
  )
  const grid = el('div', 'sl-grid')
  const empty = el('div', 'sl-empty', 'Nothing to sell. Go catch some treasure!')
  main.append(market, grid, empty)

  const side = el(
    'div',
    'sl-side',
    `<div class="sl-count"></div>
     <div class="sl-line"><span>Treasure value</span><b class="sl-value"></b></div>
     <div class="sl-line"><span>Market</span><b class="sl-rate"></b></div>
     <hr>
     <div class="sl-getlb">You get</div><div class="sl-get"></div>`,
  )
  const buttons = el('div', 'sl-buttons')
  const sellPicked = el('button', 'sl-btn', 'Sell Selected')
  const sellAll = el('button', 'sl-btn', 'Sell All')
  sellPicked.type = sellAll.type = 'button'
  sellPicked.addEventListener('click', () => sell(picked()))
  sellAll.addEventListener('click', () => sell(sellable()))
  buttons.append(sellPicked, sellAll, el('div', 'sl-note', '★ Favorites are protected'))
  side.append(buttons)

  body.append(main, side)
  win.append(head, body)
  root.append(win)
  root.addEventListener('pointerdown', (e) => {
    if (e.target === root) closeSellShop()
  })
  document.body.append(root)

  const q = (s) => root.querySelector(s)
  ui = {
    market, grid, empty, side, sellPicked, sellAll,
    mood: q('.sl-mood'), trend: q('.sl-trend'), mult: q('.sl-mult'), mark: q('.sl-mark'), left: q('.sl-left'),
    count: q('.sl-count'), value: q('.sl-value'), rate: q('.sl-rate'), get: q('.sl-get'),
  }
  onBag(refresh)
}

export function openSellShop() {
  if (isOpen || modal.current) return
  if (!root) build()
  isOpen = true
  modal.current = 'sell'
  openedAtStall = near // opened from the HUD elsewhere: walking never closes it
  root.hidden = false
  document.exitPointerLock?.()
  selected.clear()
  shownMarket = ''
  refresh()
  sfx.pop()
  promptEl?.classList.add('ms-hide')
}

export function closeSellShop() {
  if (!isOpen) return
  isOpen = false
  modal.current = null
  root.hidden = true
  promptEl?.classList.toggle('ms-hide', !near)
}

// Builds the stall and wires E / the prompt. Call update(dt) each frame.
export function createSellShop(scene) {
  stall = buildSellStall(scene)
  promptEl = el('button', 'ms-prompt ms-hide')
  promptEl.type = 'button'
  promptEl.innerHTML = '<span class="ms-key">E</span><span class="ms-ptext"><small>SELL</small>Sell Treasure</span>'
  promptEl.addEventListener('click', openSellShop)
  document.body.append(promptEl)
  onKey('KeyE', () => {
    if (isOpen) closeSellShop()
    else if (near && !modal.current) openSellShop()
    else return false
    return true
  })
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && isOpen) closeSellShop()
  })
  return {
    update(dt) {
      stall.update(dt)
      const p = player.position
      const d = Math.hypot(p.x - stall.front.x, p.z - stall.front.z)
      const range = SELL.stall.promptRange
      const nowNear = d < range
      if (nowNear !== near) {
        near = nowNear
        promptEl.classList.toggle('ms-hide', !near || isOpen)
      }
      if (isOpen && openedAtStall && d > range * 1.8) closeSellShop() // walked away
      if (isOpen && refreshMarket()) refreshSummary()
    },
  }
}
