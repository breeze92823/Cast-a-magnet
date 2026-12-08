// The Pets and Crew windows (HUD buttons): everything owned; equip / unequip, lock, sell.
import { SIZES, SUMMON } from '../config.js'
import { sfx } from '../fishing/audio.js'
import { RARITIES, formatMoney } from '../fishing/items.js'
import * as prog from '../progression.js'
import { unitIcon } from '../creatures.js'
import { createWindow } from './window.js'
import { FX_ICONS } from './featureIcons.js'
import { button, el } from './dom.js'

export const powerText = (kind, u) => {
  const v = prog.unitPower(kind, u)
  if (kind === 'crew') return `${formatMoney(v)}/s`
  const pct = v * 100 // raw +luck as a percent (the team total is softened: progression.petLuck)
  return `+${pct < 10 ? pct.toFixed(1) : pct < 1e5 ? Math.round(pct).toLocaleString() : formatMoney(pct).slice(1)}% Luck`
}

export function unitCard(kind, u, onClick) {
  const def = prog.unitDef(kind, u)
  const r = RARITIES[def.rarity]
  const card = button(`inv-card v${prog.variantOf(u)}`, '', onClick)
  card.style.setProperty('--rc', r.color)
  card.style.setProperty('--rd', r.dark)
  const img = new Image()
  img.alt = ''
  img.draggable = false
  img.src = unitIcon(kind, def, prog.variantOf(u))
  const size = prog.sizeOf(u)
  card.append(img, el('span', 'inv-name', prog.unitName(kind, u)), el('span', 'inv-power', powerText(kind, u)))
  if (size) card.append(el('span', 'inv-size', SIZES[size].label.toUpperCase()))
  if (u.equipped) card.append(el('span', 'inv-on', '✔'))
  if (u.locked) card.append(el('span', 'inv-lock', '🔒'))
  return card
}

// Equipped first, then strongest first.
export const sorted = (kind) => prog.owned(kind).sort((a, b) => b.equipped - a.equipped || prog.unitPower(kind, b) - prog.unitPower(kind, a))

function inventoryWindow(kind, { title, icon, empty }) {
  let ui = null
  let selected = null
  let signature = ''
  let armed = false // SELL waits for a second tap
  const info = prog.kindInfo(kind)
  const win = createWindow(`inv-${kind}`, {
    title,
    icon,
    cls: `fx-inv fx-inv-${kind}`,
    build(body) {
      const bar = el('div', 'inv-bar')
      const stats = el('div', 'inv-stats')
      const best = button('fx-btn blue', 'EQUIP BEST', () => {
        sfx.click()
        prog.equipBest(kind)
      })
      bar.append(stats, best)
      const grid = el('div', 'inv-grid')
      const foot = el('div', 'inv-foot')
      const label = el('div', 'inv-sel')
      const equip = button('fx-btn green', '', () => {
        if (selected && prog.toggleEquip(kind, selected)) sfx.click()
        else sfx.error()
      })
      const lock = button('fx-btn blue', '', () => {
        if (!selected) return
        sfx.click()
        prog.toggleLock(kind, selected)
      })
      const sell = button('fx-btn red', '', () => {
        if (!selected || selected.locked) return sfx.error()
        if (!armed) {
          armed = true
          sell.textContent = 'SURE?'
          sfx.click()
          return
        }
        armed = false
        const u = selected
        selected = null
        prog.sellUnit(kind, u)
        sfx.coins(6)
      })
      const actions = el('div', 'inv-actions')
      actions.append(equip, lock, sell)
      foot.append(label, actions)
      body.append(bar, grid, foot)
      ui = { stats, grid, foot, label, equip, lock, sell }
    },
    render() {
      const all = sorted(kind)
      if (selected && !all.includes(selected)) selected = null
      const total = kind === 'pet' ? `Luck x${prog.petLuck().toFixed(2)}` : `${formatMoney(prog.crewIncome())}/s`
      ui.stats.innerHTML = `<span>Equipped <b>${prog.equippedUnits(kind).length}/${info.slots}</b></span><span>Owned <b>${all.length}/${SUMMON.storage}</b></span><span class="inv-total">${total}</span>`
      // The grid is rebuilt only when something in it changed (the crew pays every second).
      const sig = all.map((u) => `${u.kind}:${u.tier}:${+u.equipped}${+u.locked}${u === selected ? '*' : ''}`).join()
      if (sig === signature && ui.grid.childElementCount) return
      signature = sig
      armed = false
      const top = ui.grid.scrollTop
      ui.grid.textContent = ''
      if (!all.length) ui.grid.append(el('div', 'inv-empty', empty))
      for (const u of all) {
        const card = unitCard(kind, u, () => {
          sfx.click()
          selected = u
          win.refresh()
        })
        card.classList.toggle('sel', u === selected)
        ui.grid.append(card)
      }
      ui.grid.scrollTop = top
      ui.foot.hidden = !selected
      if (!selected) return
      ui.label.textContent = `${prog.unitName(kind, selected)} • ${powerText(kind, selected)}`
      ui.equip.textContent = selected.equipped ? 'UNEQUIP' : 'EQUIP'
      ui.equip.classList.toggle('dim', !selected.equipped && prog.equippedUnits(kind).length >= info.slots)
      ui.lock.textContent = selected.locked ? 'UNLOCK' : 'LOCK'
      ui.sell.textContent = `SELL ${formatMoney(prog.sellValue(kind, selected))}`
      ui.sell.classList.toggle('dim', selected.locked)
    },
    onClose() {
      selected = null
      signature = ''
    },
  })
  return win
}

export const petsWindow = inventoryWindow('pet', { title: 'PETS', icon: FX_ICONS.dog, empty: 'No pets yet. Hatch an egg at the EGGS stall!' })
export const crewWindow = inventoryWindow('crew', { title: 'CREW', icon: FX_ICONS.crew, empty: 'No crew yet. Open a chest at the CREW stall!' })
