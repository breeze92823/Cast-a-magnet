// The Merchant: potions for money. The stock is the same for everyone and changes every
// MERCHANT.period; a potion starts as soon as it is bought (the boost shows under Luck).
import { MERCHANT, MUTATIONS_INFO } from '../config.js'
import { sfx } from '../fishing/audio.js'
import { RARITIES, formatMoney } from '../fishing/items.js'
import { getMoney } from '../economy.js'
import * as prog from '../progression.js'
import { createWindow } from './window.js'
import { potionIcon } from './featureIcons.js'
import { button, el, replay } from './dom.js'

const effectText = (effect) =>
  effect === 'luck2' ? '2x Luck on every cast' : effect === 'luck4' ? '4x Luck on every cast' : `x${MERCHANT.mutationBoost} chance of ${MUTATIONS_INFO[effect].label} treasure`
export const formatTime = (s) => `${Math.floor(s / 60)}m ${String(Math.floor(s % 60)).padStart(2, '0')}s`

let ui = null
let shownWindow = -1
let expanded = null

export const merchantWindow = createWindow('merchant', {
  title: 'MERCHANT',
  icon: potionIcon('#b05cff'),
  cls: 'fx-merchant',
  build(body) {
    const head = el('div', 'mc-head', `<div>NEW STOCK IN</div><b></b><small>Same stock in every server • new stock every ${MERCHANT.period / 60} minutes</small>`)
    const list = el('div', 'mc-list')
    const rows = MERCHANT.potions.map((p) => {
      const r = RARITIES[p.rarity]
      const row = el('div', 'mc-row')
      row.style.setProperty('--rc', r.color)
      row.style.setProperty('--rd', r.dark)
      row.style.setProperty('--pc', p.color)
      const main = button('mc-main', '', () => {
        sfx.click()
        expanded = expanded === p.id ? null : p.id
        merchantWindow.refresh()
      })
      const sub = el('div', 'mc-sub')
      const info = el('div', 'mc-info')
      info.append(el('div', 'mc-name', p.name), sub)
      const side = el('div', 'mc-side')
      const price = el('div', 'mc-price', formatMoney(p.price))
      side.append(price, el('div', 'mc-badge', r.label))
      main.append(el('i', 'mc-icon', potionIcon(p.color)), info, side)
      const more = el('div', 'mc-more', `<span>${effectText(p.effect)} for ${p.minutes} minutes.</span>`)
      const buy = button('fx-btn green', '', () => {
        if (!prog.buyPotion(p.id)) {
          sfx.coins(8)
          replay(row, 'ms-bought')
        } else {
          sfx.error()
          replay(row, 'ms-shake')
        }
      })
      more.append(buy)
      row.append(main, more)
      list.append(row)
      return { p, row, main, sub, price, more, buy }
    })
    body.append(head, list)
    ui = { clock: head.querySelector('b'), rows }
  },
  render() {
    shownWindow = prog.stockWindow()
    ui.clock.textContent = formatTime(prog.restockIn())
    for (const { p, row, main, sub, price, more, buy } of ui.rows) {
      const stock = prog.stockOf(p.id)
      const effect = p.effect.startsWith('luck') ? `${p.minutes} MIN` : `x${MERCHANT.mutationBoost} ${MUTATIONS_INFO[p.effect].label.toUpperCase()} • ${p.minutes} MIN`
      sub.innerHTML = `<span class="mc-time">${effect}</span>${stock ? `<span>x${stock} STOCK</span>` : '<span class="ms-poor">OUT OF STOCK</span>'}`
      price.className = `mc-price ${!stock ? 'none' : getMoney() < p.price ? 'ms-poor' : 'ms-cash'}`
      row.classList.toggle('out', !stock)
      const on = expanded === p.id
      row.classList.toggle('open', on)
      main.setAttribute('aria-expanded', String(on))
      more.hidden = !on
      buy.textContent = stock ? `BUY ${formatMoney(p.price)}` : 'OUT OF STOCK'
      buy.classList.toggle('dim', !stock || getMoney() < p.price)
    }
  },
})

// Ticks the countdown while the window is open (and restocks it).
export function updateMerchant() {
  if (!merchantWindow.isOpen) return
  if (prog.stockWindow() !== shownWindow) return merchantWindow.refresh()
  const t = formatTime(prog.restockIn())
  if (ui.clock.textContent !== t) ui.clock.textContent = t
}
