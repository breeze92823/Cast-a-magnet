// PETS and FISHING CREW windows (HUD dock bar): what you own (equip / lock / release), Equip Best,
// Release All, money-bought extra slots, and for pets the Pet Index of every pet per egg.
// The data is progression.js (pets / crew lists in save.prog()).
import { CHESTS, EGGS, SIZES, SUMMON } from '../config.js'
import { sfx } from '../fishing/audio.js'
import { ICONS } from '../fishing/icons.js'
import { RARITIES, formatMoney } from '../fishing/items.js'
import * as prog from '../progression.js'
import { unitIcon } from '../creatures.js'
import { FX_ICONS } from '../shop/featureIcons.js'
import { powerText } from '../shop/inventory.js'
import { btn, createFrame, el, esc, flashMsg, ot } from './frame.js'
import { UI_ICONS } from './icons.js'
import { buySlot, nextSlotPrice } from './rewards.js'

// Icons render one WebGL frame each, so a big grid fills in a few per frame.
const queue = []
let pumping = false
function lazyIcon(img, make) {
  queue.push([img, make])
  if (pumping) return
  pumping = true
  const pump = () => {
    const end = performance.now() + 8
    while (queue.length && performance.now() < end) {
      const [i, f] = queue.shift()
      if (i.isConnected) i.src = f()
    }
    if (queue.length) requestAnimationFrame(pump)
    else pumping = false
  }
  requestAnimationFrame(pump)
}

const SORTS = {
  best: { label: 'Best', fn: (k) => (a, b) => b.equipped - a.equipped || prog.unitPower(k, b) - prog.unitPower(k, a) },
  rarity: { label: 'Rarity', fn: (k) => (a, b) => prog.unitDef(k, b).r - prog.unitDef(k, a).r || prog.unitPower(k, b) - prog.unitPower(k, a) },
  name: { label: 'Name', fn: (k) => (a, b) => prog.unitName(k, a).localeCompare(prog.unitName(k, b)) },
}

function unitsWindow(kind, cfg) {
  let tab = 'mine'
  let sort = 'best'
  let selected = null
  let sig = ''
  let armed = null // 'one' | 'all': release waits for a second tap
  let ui = null
  let bulk = false // Release All: one render at the end
  const noun = cfg.noun

  const releasable = () => prog.owned(kind).filter((u) => !u.locked && !u.equipped)

  function card(u) {
    const def = prog.unitDef(kind, u)
    const r = RARITIES[def.rarity]
    const b = btn(`ucard v${prog.variantOf(u)}${u === selected ? ' sel' : ''}${u.equipped ? ' on' : ''}`, '', () => {
      selected = u === selected ? null : u
      armed = null
      win.refresh()
    })
    b.style.setProperty('--rc', r.color)
    b.style.setProperty('--rd', r.dark)
    const img = new Image()
    img.alt = ''
    img.draggable = false
    lazyIcon(img, () => unitIcon(kind, def, prog.variantOf(u)))
    b.append(el('span', 'tc-name', esc(prog.unitName(kind, u))), img, el('span', 'uc-pow uo', powerText(kind, u)), el('span', 'rpill', ot(r.label)))
    const size = prog.sizeOf(u)
    if (size) b.append(el('span', 'uc-size uo', SIZES[size].label.toUpperCase()))
    if (u.equipped) b.append(el('i', 'uc-on', UI_ICONS.check))
    if (u.locked) b.append(el('i', 'uc-lock', UI_ICONS.lock))
    return b
  }

  function buildIndex(view) {
    const top = el('div', 'uw-note idx-count')
    const list = el('div', 'idx-list')
    view.append(top, list)
    const sources = kind === 'pet' ? EGGS : CHESTS
    for (const src of sources) {
      const sec = el('div', 'idx-sec')
      sec.append(el('div', 'idx-head uo', esc(src.name)))
      const row = el('div', 'idx-row')
      for (const def of src.units) {
        const r = RARITIES[def.rarity]
        const t = el('div', 'idx-tile')
        t.style.setProperty('--rc', r.color)
        t.style.setProperty('--rd', r.dark)
        const img = new Image()
        img.alt = ''
        img.draggable = false
        t.append(img, el('span', 'idx-name'), el('span', 'rpill', ot(r.label)))
        t.dataset.id = def.id
        row.append(t)
        t._img = img
        t._def = def
      }
      sec.append(row)
      list.append(sec)
    }
    return { top, list }
  }

  function renderIndex() {
    const tiles = ui.idx.list.querySelectorAll('.idx-tile')
    let seen = 0
    for (const t of tiles) {
      const known = prog.seen(kind, t._def.id)
      seen += known
      if (t.dataset.known === String(known)) continue
      t.dataset.known = String(known)
      t.classList.toggle('unknown', !known)
      t.querySelector('.idx-name').textContent = known ? t._def.name : '???'
      lazyIcon(t._img, () => unitIcon(kind, t._def, 0))
    }
    ui.idx.top.innerHTML = `Discovered <b>${seen} / ${tiles.length}</b> ${noun.plural}. ${esc(cfg.indexHint)}`
  }

  function renderMine() {
    const all = prog.owned(kind).sort(SORTS[sort].fn(kind))
    if (selected && !all.includes(selected)) selected = null
    const slots = prog.slotsOf(kind)
    const eq = prog.equippedUnits(kind).length
    ui.eq.innerHTML = `<i>${cfg.icon}</i>${esc(cfg.eqLabel)} <b>${eq} / ${slots}</b>`
    const price = nextSlotPrice(kind)
    ui.slot.hidden = price == null
    if (price != null) ui.slot.innerHTML = `${ot(`+1 ${noun.slot}`)}<span class="slot-price"><i>${ICONS.cash}</i>${formatMoney(price)}</span>`
    ui.owned.innerHTML = `Owned <b>${all.length} / ${SUMMON.storage}</b>`
    const rel = releasable()
    ui.relAll.classList.toggle('dim', !rel.length)
    ui.relAll.innerHTML = ot(armed === 'all' ? `SURE? +${formatMoney(rel.reduce((s, u) => s + prog.sellValue(kind, u), 0))}` : 'Release All')
    ui.sel.value = sort

    const s = `${sort}|` + all.map((u) => `${u.kind}:${u.tier}:${+u.equipped}${+u.locked}${u === selected ? '*' : ''}`).join()
    if (s !== sig) {
      sig = s
      const top = ui.grid.scrollTop
      ui.grid.textContent = ''
      if (!all.length) {
        const e = el('div', 'uw-empty')
        e.append(el('i', 'uw-empty-art uw-bob', cfg.icon), el('div', 'uw-empty-title uo', `No ${noun.plural} yet`), el('div', 'uw-empty-sub', esc(cfg.empty)))
        ui.grid.append(e)
      }
      for (const u of all) ui.grid.append(card(u))
      ui.grid.scrollTop = top
    }
    ui.foot.hidden = !selected
    if (!selected) return
    ui.fName.innerHTML = `<b>${esc(prog.unitName(kind, selected))}</b><span>${powerText(kind, selected)}</span>`
    const full = !selected.equipped && eq >= slots
    ui.equip.innerHTML = ot(selected.equipped ? 'UNEQUIP' : 'EQUIP')
    ui.equip.classList.toggle('dim', full)
    ui.lock.innerHTML = `<i>${UI_ICONS.lock}</i>${ot(selected.locked ? 'UNLOCK' : 'LOCK')}`
    ui.release.innerHTML = ot(armed === 'one' ? `SURE? +${formatMoney(prog.sellValue(kind, selected))}` : `RELEASE ${formatMoney(prog.sellValue(kind, selected))}`)
    ui.release.classList.toggle('dim', selected.locked || selected.equipped)
  }

  const win = createFrame(kind === 'pet' ? 'pets' : 'crew', {
    title: cfg.title,
    icon: cfg.icon,
    theme: cfg.theme,
    size: 'big',
    build(body) {
      const tabs = el('div', 'uw-tabs')
      const tMine = btn('utab', ot(cfg.mineTab), () => setTab('mine'))
      const tIdx = btn('utab', ot(cfg.indexTab), () => setTab('index'))
      const team = el('div', 'uw-team uo')
      const best = btn('ubtn grey', `<i>${cfg.icon}</i>${ot('Equip Best')}`, () => {
        if (!prog.owned(kind).length) return sfx.error()
        prog.equipBest(kind)
        flashMsg(body, `Equipped your best ${noun.plural}!`, 'good')
      })
      tabs.append(tMine, tIdx, team, el('div', 'uw-grow'), best)

      const vMine = el('div', 'uw-view units-view')
      const bar = el('div', 'uw-bar')
      const eq = el('div', 'uw-stat')
      const slot = btn('slotbtn', '', () => {
        const why = buySlot(kind)
        if (why === 'money') {
          sfx.error()
          flashMsg(body, 'Not enough money for that slot.', 'bad')
        } else if (!why) {
          sfx.coins(6)
          flashMsg(body, `+1 ${noun.slot}!`, 'good')
        }
      }, false)
      const owned = el('div', 'uw-stat')
      const relAll = btn('ubtn red small', '', () => {
        const list = releasable()
        if (!list.length) return sfx.error()
        if (armed !== 'all') {
          armed = 'all'
          return win.refresh()
        }
        armed = null
        let got = 0
        bulk = true
        for (const u of list) got += prog.sellUnit(kind, u)
        bulk = false
        win.refresh()
        sfx.coins(10)
        flashMsg(body, `Released ${list.length} for +${formatMoney(got)}`, 'good')
      })
      const sel = el('select', 'uw-select')
      sel.setAttribute('aria-label', 'Sort')
      for (const [k, s] of Object.entries(SORTS)) sel.append(new Option(`Sort: ${s.label}`, k))
      sel.addEventListener('change', () => {
        sort = sel.value
        win.refresh()
      })
      bar.append(eq, slot, owned, el('div', 'uw-grow'), relAll, sel)
      const grid = el('div', 'uw-grid ugrid')
      const foot = el('div', 'uw-foot')
      const fName = el('div', 'uw-foot-name')
      const equip = btn('ubtn green', '', () => {
        if (!selected || !prog.toggleEquip(kind, selected)) {
          sfx.error()
          flashMsg(body, `All ${noun.slot}s are full. Unequip one or buy a slot.`, 'bad')
        }
      })
      const lock = btn('ubtn blue', '', () => selected && prog.toggleLock(kind, selected))
      const release = btn('ubtn red', '', () => {
        if (!selected || selected.locked || selected.equipped) {
          sfx.error()
          return flashMsg(body, selected?.locked ? 'Unlock it first.' : 'Unequip it first.', 'bad')
        }
        if (armed !== 'one') {
          armed = 'one'
          return win.refresh()
        }
        armed = null
        const got = prog.sellUnit(kind, selected)
        selected = null
        sfx.coins(6)
        flashMsg(body, `+${formatMoney(got)}`, 'good')
      })
      const acts = el('div', 'uw-foot-acts')
      acts.append(equip, lock, release)
      foot.append(fName, acts)
      vMine.append(bar, grid, foot)

      const vIdx = el('div', 'uw-view idx-view')
      body.append(tabs, vMine, vIdx)
      ui = { tMine, tIdx, team, vMine, vIdx, eq, slot, owned, relAll, sel, grid, foot, fName, equip, lock, release, idx: null }
      if (!cfg.indexTab) tIdx.remove()
      function setTab(t) {
        tab = t
        armed = null
        if (t === 'index' && !ui.idx) ui.idx = buildIndex(vIdx)
        win.refresh()
      }
    },
    render() {
      if (bulk) return
      ui.tMine.classList.toggle('on', tab === 'mine')
      ui.tIdx.classList.toggle('on', tab === 'index')
      ui.vMine.hidden = tab !== 'mine'
      ui.vIdx.hidden = tab !== 'index'
      ui.team.innerHTML = cfg.team()
      if (tab === 'mine') renderMine()
      else renderIndex()
    },
    onOpen() {
      sig = ''
      armed = null
    },
    onClose() {
      selected = null
      armed = null
    },
  })
  return win
}

export const petsWin = unitsWindow('pet', {
  title: 'PETS',
  icon: FX_ICONS.dog,
  theme: 'orange',
  mineTab: 'My Pets',
  indexTab: 'Pet Index',
  eqLabel: 'Equipped',
  noun: { plural: 'pets', slot: 'pet slot' },
  empty: 'Pets you hatch show up here. Equip them to boost your Luck.',
  indexHint: 'Hatch eggs at the EGGS stall to find more.',
  team: () => `Team <b>+${Math.round((prog.petLuck() - 1) * 100)}% Luck</b>`,
})

export const crewWin = unitsWindow('crew', {
  title: 'FISHING CREW',
  icon: FX_ICONS.crew,
  theme: 'blue',
  mineTab: 'My Crew',
  indexTab: 'Crew Index',
  eqLabel: 'Out',
  noun: { plural: 'fishermen', slot: 'fisherman' },
  empty: 'Fishermen from crew chests work your dock and earn money while you play.',
  indexHint: 'Open chests at the CREW stall to hire more.',
  team: () => `Earning <b>${formatMoney(prog.crewIncome())}/s</b>`,
})
