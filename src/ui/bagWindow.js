// BAG window (HUD Bag button): Treasures (the unsold catches: grid + a detail panel with Favorite /
// Sell) and Consumables (stored potions to drink, plus the boosts running now).
import { MERCHANT, MUTATIONS_INFO, SELL } from '../config.js'
import { sfx } from '../fishing/audio.js'
import { ICONS } from '../fishing/icons.js'
import { RARITIES, formatKg, formatMoney } from '../fishing/items.js'
import { thumbnail } from '../fishing/hud.js'
import * as save from '../fishing/save.js'
import * as prog from '../progression.js'
import { marketNow, payout } from '../market.js'
import { potionIcon } from '../shop/featureIcons.js'
import { btn, createFrame, el, esc, flashMsg, fmtTime, ot, replay } from './frame.js'
import { UI_ICONS } from './icons.js'
import { drinkPotion, potionBag, potionDef, recordSale } from './rewards.js'

const SORTS = {
  value: { label: 'Value', fn: (a, b) => b.value - a.value },
  rarity: { label: 'Rarity', fn: (a, b) => RARITIES[b.rarity].tier - RARITIES[a.rarity].tier || b.value - a.value },
  weight: { label: 'Weight', fn: (a, b) => b.kg - a.kg },
  newest: { label: 'Newest', fn: (a, b) => b.uid - a.uid },
}
const EFFECT_LABEL = { luck2: '2x Luck', luck4: '4x Luck' }
const effectLabel = (e) => EFFECT_LABEL[e] || `${MUTATIONS_INFO[e]?.label || e} x${MERCHANT.mutationBoost}`
const effectColor = (e) => MERCHANT.potions.find((p) => p.effect === e)?.color || '#7dea5c'

let deps = { openShop: () => {} }
export const setBagDeps = (d) => Object.assign(deps, d)

let tab = 'treasures'
let sort = 'value'
let selected = null // uid
let sig = ''
let ui = null

const sellPrice = (c) => payout(c.value * prog.payoutMult(), marketNow().mult)
const sortedBag = () => [...save.getBag()].sort(SORTS[sort].fn)

function card(c) {
  const r = RARITIES[c.rarity]
  const b = btn(`tcard${c.uid === selected ? ' sel' : ''}`, '', () => {
    selected = c.uid
    bag.refresh()
  })
  b.style.setProperty('--rc', r.color)
  b.style.setProperty('--rd', r.dark)
  const img = new Image()
  img.alt = ''
  img.draggable = false
  img.src = thumbnail(c.id, c.mutation)
  b.append(
    el('span', 'tc-name', esc(c.name)),
    img,
    el('span', 'tc-kg uo', `${formatKg(c.kg)} KG`),
    el('span', 'tc-val uo', formatMoney(c.value)),
    el('span', 'rpill', ot(r.label)),
  )
  if (c.fav) b.append(el('i', 'tc-fav', UI_ICONS.star))
  return b
}

function buildTreasures(view) {
  const main = el('div', 'bag-main')
  const bar = el('div', 'uw-bar')
  const count = el('div', 'uw-stat', `<i>${ICONS.bag}</i><span></span>`)
  const total = el('div', 'uw-stat cash', `<i>${ICONS.cash}</i><span></span>`)
  const sel = el('select', 'uw-select')
  sel.setAttribute('aria-label', 'Sort')
  for (const [k, s] of Object.entries(SORTS)) sel.append(new Option(`Sort: ${s.label}`, k))
  sel.addEventListener('change', () => {
    sort = sel.value
    sig = ''
    bag.refresh()
  })
  bar.append(count, total, el('div', 'uw-grow'), sel)
  const grid = el('div', 'uw-grid tgrid')
  main.append(bar, grid)

  const detail = el('div', 'bag-detail')
  const art = el('div', 'bd-art')
  const artImg = new Image()
  artImg.alt = ''
  artImg.draggable = false
  const pill = el('span', 'rpill big')
  art.append(artImg, pill)
  const name = el('div', 'bd-name uo')
  const stats = el('div', 'bd-stats')
  const kg = el('div', 'bd-stat', `<span class="bd-lb">Weight</span><span class="bd-v"><i>${UI_ICONS.weight}</i><b></b></span>`)
  const val = el('div', 'bd-stat', `<span class="bd-lb">Value</span><span class="bd-v cash"><i>${ICONS.cash}</i><b></b></span>`)
  stats.append(kg, val)
  const odds = el('div', 'bd-odds')
  const fav = btn('ubtn yellow', '', () => {
    if (selected == null) return
    save.toggleFavorite(selected)
  })
  const sell = btn('ubtn green', '', () => {
    const c = save.getBag().find((x) => x.uid === selected)
    if (!c || c.fav) return sfx.error()
    const totalPaid = sellPrice(c)
    save.sellItems([c.uid], totalPaid)
    recordSale(totalPaid)
    sfx.coins(5)
    flashMsg(detail, `+${formatMoney(totalPaid)}`, 'good')
    selected = null
  }, false)
  const actions = el('div', 'bd-actions')
  actions.append(fav, sell)
  detail.append(art, el('div', 'bd-info'), actions)
  detail.querySelector('.bd-info').append(name, stats, odds)
  view.append(main, detail)
  return { count, total, sel, grid, detail, artImg, pill, art, name, kg, val, odds, fav, sell }
}

function buildConsumables(view) {
  const note = el('div', 'uw-note', 'Drink a potion for more Luck. The time only runs while you play.')
  const active = el('div', 'cons-active')
  const list = el('div', 'cons-list')
  const empty = el('div', 'uw-empty')
  empty.append(
    el('i', 'uw-empty-art uw-bob', potionIcon('#7dea5c')),
    el('div', 'uw-empty-title uo', 'No potions yet!'),
    el('div', 'uw-empty-sub', 'Get Luck potions from Daily rewards, Playtime Gifts and the Merchant, and drink them whenever you like.'),
    btn('ubtn green wide', `<i>${ICONS.basket}</i>${ot('Shop')}`, () => {
      bag.close()
      deps.openShop()
    }),
  )
  view.append(note, active, list, empty)
  return { active, list, empty }
}

function renderTreasures() {
  const items = sortedBag()
  if (selected != null && !items.some((c) => c.uid === selected)) selected = null
  if (selected == null && items.length) selected = items[0].uid
  ui.t.count.querySelector('span').textContent = `${items.length} / ${SELL.bagMax}`
  ui.t.total.querySelector('span').textContent = formatMoney(items.reduce((s, c) => s + c.value, 0))
  ui.t.sel.value = sort
  const s = `${sort}|${selected}|` + items.map((c) => `${c.uid}${c.fav ? 'f' : ''}`).join()
  if (s !== sig) {
    sig = s
    const top = ui.t.grid.scrollTop
    ui.t.grid.textContent = ''
    if (!items.length) {
      const e = el('div', 'uw-empty')
      e.append(el('i', 'uw-empty-art uw-bob', ICONS.bag), el('div', 'uw-empty-title uo', 'Your bag is empty'), el('div', 'uw-empty-sub', 'Cast your magnet at the FISHING SPOT on your dock to catch treasure.'))
      ui.t.grid.append(e)
    }
    for (const c of items) ui.t.grid.append(card(c))
    ui.t.grid.scrollTop = top
  }
  const c = items.find((x) => x.uid === selected)
  ui.t.detail.classList.toggle('none', !c)
  if (!c) return
  const r = RARITIES[c.rarity]
  ui.t.detail.style.setProperty('--rc', r.color)
  ui.t.detail.style.setProperty('--rd', r.dark)
  const src = thumbnail(c.id, c.mutation)
  if (ui.t.artImg.getAttribute('src') !== src) {
    ui.t.artImg.src = src
    replay(ui.t.art, 'uw-bump')
  }
  ui.t.pill.innerHTML = ot(r.label)
  ui.t.name.textContent = c.name
  ui.t.kg.querySelector('b').textContent = `${formatKg(c.kg)} KG`
  ui.t.val.querySelector('b').textContent = formatMoney(c.value)
  ui.t.odds.innerHTML = `Odds <b>1 in ${c.odds.toLocaleString()}</b>${c.mutation ? ` <span style="color:${MUTATIONS_INFO[c.mutation].color}">• ${MUTATIONS_INFO[c.mutation].label} x${MUTATIONS_INFO[c.mutation].value}</span>` : ''}`
  ui.t.fav.innerHTML = `<i>${c.fav ? UI_ICONS.star : UI_ICONS.starOff}</i>${ot(c.fav ? 'FAVORITED' : 'FAVORITE')}`
  ui.t.sell.innerHTML = c.fav ? ot('FAVORITES KEPT') : `<i>${ICONS.cash}</i>${ot(`SELL ${formatMoney(sellPrice(c))}`)}`
  ui.t.sell.classList.toggle('dim', !!c.fav)
}

function renderConsumables() {
  const boosts = prog.boosts()
  ui.c.active.textContent = ''
  for (const [effect, secs] of boosts) {
    const b = el('div', 'boostpill')
    b.style.setProperty('--pc', effectColor(effect))
    b.innerHTML = `<i>${potionIcon(effectColor(effect))}</i><span>${esc(effectLabel(effect))}</span><b>${fmtTime(secs)}</b>`
    ui.c.active.append(b)
  }
  const stash = potionBag()
  const s = stash.map(([id, n]) => `${id}:${n}`).join()
  ui.c.empty.hidden = stash.length > 0
  if (ui.c.list.dataset.sig === s) return
  ui.c.list.dataset.sig = s
  ui.c.list.textContent = ''
  for (const [id, n] of stash) {
    const p = potionDef(id)
    const r = RARITIES[p.rarity] || RARITIES.common
    const row = el('div', 'cons-row')
    row.style.setProperty('--rc', r.color)
    row.style.setProperty('--rd', r.dark)
    const drink = btn('ubtn green', ot('DRINK'), () => {
      const why = drinkPotion(id)
      if (why === 'max') {
        sfx.error()
        flashMsg(row, 'That boost is already full!', 'bad')
      } else if (!why) sfx.sparkle()
    }, false)
    row.append(
      el('i', 'cons-art', potionIcon(p.color)),
      el('div', 'cons-txt', `<b class="uo">${esc(p.name)}</b><span>${p.minutes} MIN • ${esc(effectLabel(p.effect))}</span>`),
      el('div', 'cons-n uo', `x${n}`),
      drink,
    )
    ui.c.list.append(row)
  }
}

export const bag = createFrame('bag', {
  title: 'BAG',
  icon: ICONS.bag,
  theme: 'orange',
  size: 'big',
  tick: true,
  build(body) {
    const tabs = el('div', 'uw-tabs')
    const tT = btn('utab', ot('Treasures'), () => setTab('treasures'))
    const tC = btn('utab', ot('Consumables'), () => setTab('consumables'))
    const badge = el('span', 'ubadge uo hide')
    tC.append(badge)
    tabs.append(tT, tC)
    const vT = el('div', 'uw-view bag-tview')
    const vC = el('div', 'uw-view bag-cview')
    body.append(tabs, vT, vC)
    ui = { tT, tC, badge, vT, vC, t: buildTreasures(vT), c: buildConsumables(vC) }
    function setTab(t) {
      tab = t
      bag.refresh()
    }
  },
  render() {
    ui.tT.classList.toggle('on', tab === 'treasures')
    ui.tC.classList.toggle('on', tab === 'consumables')
    ui.vT.hidden = tab !== 'treasures'
    ui.vC.hidden = tab !== 'consumables'
    const n = potionBag().reduce((s, [, k]) => s + k, 0)
    ui.badge.textContent = n
    ui.badge.classList.toggle('hide', !n || tab === 'consumables')
    if (tab === 'treasures') renderTreasures()
    else renderConsumables()
  },
  onOpen(body, which) {
    if (which) tab = which
    sig = ''
  },
})
