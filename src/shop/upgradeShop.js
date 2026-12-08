// The Upgrades window (money: Luck, Rope Length, Reel Power), the Rebirth window and the Rebirth
// Shop (perks paid with Rebirth Tokens, which are only earned: 1 per rebirth).
import { FISHING, PERKS, REBIRTH, UPGRADES } from '../config.js'
import { sfx } from '../fishing/audio.js'
import { ICONS } from '../fishing/icons.js'
import { formatMoney } from '../fishing/items.js'
import { equippedMagnet, getMoney, getRebirths } from '../economy.js'
import * as prog from '../progression.js'
import { createWindow } from './window.js'
import { FX_ICONS } from './featureIcons.js'
import { button, el, replay } from './dom.js'

const x2 = (n) => `×${n.toFixed(2)}`
const gateRows = (depth) => Math.floor((depth - 3 - FISHING.dive.firstGate) / FISHING.dive.gateEvery) + 1

function feedback(ok, node, coins) {
  if (ok) {
    sfx.coins(coins)
    replay(node, 'ms-bought')
  } else {
    sfx.error()
    replay(node, 'ms-shake')
  }
}

// --- Upgrades ------------------------------------------------------------------------------
const CARDS = {
  luck: {
    icon: FX_ICONS.clover,
    label: 'Base Luck',
    value: (l) => x2(prog.upgradeValue('luck', l)),
    sub: (l, n) => {
      const rest = prog.petLuck() * prog.potionLuck() * (equippedMagnet().luck || 1)
      const total = (k) => x2(prog.upgradeValue('luck', k) * rest)
      return n === l ? `Total Luck ${total(l)}` : `Total Luck ${total(l)} → ${total(n)}`
    },
    desc: 'Start every cast with more Luck.',
  },
  rope: {
    icon: FX_ICONS.rope,
    label: 'Depth',
    value: (l) => `${prog.upgradeValue('rope', l)}m`,
    sub: (l, n) => {
      const rows = (k) => gateRows(prog.upgradeValue('rope', k))
      return n === l ? `${rows(l)} gate rows` : `${rows(l)} → ${rows(n)} gate rows`
    },
    desc: 'Go deeper and reach more powerful gates.',
  },
  reel: {
    icon: FX_ICONS.reel,
    label: 'Reel Power',
    value: (l) => x2(prog.upgradeValue('reel', l)),
    sub: () => '',
    desc: 'Pull heavy treasure up faster.',
  },
}

let upgradeCards = null
export const upgradesWindow = createWindow('upgrades', {
  title: 'UPGRADES',
  icon: FX_ICONS.arrowUp,
  cls: 'fx-upgrades',
  build(body) {
    const grid = el('div', 'up-grid')
    upgradeCards = Object.entries(CARDS).map(([id, c]) => {
      const card = el('div', 'up-card')
      const q = { level: el('div', 'up-lv'), now: el('div', 'fx-compare'), sub: el('div', 'up-sub'), price: el('div', 'up-price') }
      const buy = button('fx-btn green', '', () => feedback(prog.buyUpgrade(id), card, 8))
      card.append(el('i', 'up-icon', c.icon), el('div', 'up-name', UPGRADES[id].name), q.level, el('div', 'up-label', c.label), q.now, q.sub, el('div', 'up-desc', c.desc), q.price, buy)
      grid.append(card)
      return { id, c, q, buy }
    })
    body.append(grid)
  },
  render() {
    for (const { id, c, q, buy } of upgradeCards) {
      const l = prog.upgradeLevel(id)
      const max = prog.upgradeMaxed(id)
      const n = max ? l : l + 1
      q.level.textContent = max ? `LV ${l + 1} • MAX` : `LV ${l + 1}`
      q.now.innerHTML = max ? `<b class="up">${c.value(l)}</b>` : `<b>${c.value(l)}</b><em>▶</em><b class="up">${c.value(n)}</b>`
      q.sub.textContent = c.sub(l, n)
      const price = prog.upgradePrice(id)
      const poor = getMoney() < price
      q.price.innerHTML = max ? '' : `<i>${ICONS.cash}</i><span class="${poor ? 'ms-poor' : 'ms-cash'}">${formatMoney(price)}</span>`
      buy.disabled = max
      buy.classList.toggle('dim', poor || max)
      buy.innerHTML = max ? 'MAXED' : `<i>${FX_ICONS.arrowUp}</i>UPGRADE`
    }
  },
})

// --- Rebirth Shop ----------------------------------------------------------------------------
const pct = (v) => `+${Math.round(v * 100)}%`
const hours = (h) => `${Math.floor(h)}h${h % 1 ? ' 30m' : ''}`
const PERK_CARDS = {
  walk: {
    icon: FX_ICONS.shoe,
    value: (l) => prog.walkSpeed(l).toFixed(1),
    sub: (l, n) => `${pct(prog.perkValue('walk', l))} → ${pct(prog.perkValue('walk', n))} faster`,
  },
  fish: {
    icon: ICONS.magnet,
    value: (l) => x2(1 + prog.perkValue('fish', l)),
    sub: (l, n) => {
      const secs = (k) => (prog.ropeDepth() / (FISHING.dive.speed * (1 + prog.perkValue('fish', k)))).toFixed(1)
      return `Dive ${secs(l)}s → ${secs(n)}s`
    },
  },
  mutation: {
    icon: FX_ICONS.gem,
    value: (l) => pct(prog.perkValue('mutation', l)),
    sub: (l, n) => {
      const one = (k) => Math.round(128 / (1 + prog.perkValue('mutation', k)))
      return `Gold 1 in ${one(l)} → 1 in ${one(n)}`
    },
  },
  payout: { icon: FX_ICONS.tote, value: (l) => pct(prog.perkValue('payout', l)), sub: () => 'More from sales and your dock' },
  offline: { icon: FX_ICONS.clock, value: (l) => hours(prog.offlineHours(l)), sub: () => `Earns ${Math.round(PERKS.offline.share * 100)}% of your dock income` },
  auto: { icon: FX_ICONS.loop, value: (l) => (l ? 'Unlocked' : 'Locked'), sub: () => 'One-time unlock' },
}

let perkCards = null
let tokenCount = null
export const rebirthShopWindow = createWindow('rebirthShop', {
  title: 'REBIRTH SHOP',
  icon: FX_ICONS.token,
  cls: 'fx-rebirthshop',
  wallet: false,
  build(body) {
    const bar = el('div', 'rb-tokens', `<i>${FX_ICONS.token}</i><b>0</b><span>REBIRTH TOKENS</span><small>Earn ${REBIRTH.tokens} Rebirth Token every rebirth.</small>`)
    tokenCount = bar.querySelector('b')
    const grid = el('div', 'rb-grid')
    perkCards = Object.entries(PERK_CARDS).map(([id, c]) => {
      const card = el('div', 'rb-card')
      const q = { level: el('div', 'rb-lv'), now: el('div', 'fx-compare'), sub: el('div', 'up-sub') }
      const top = el('div', 'rb-top', `<i>${c.icon}</i>`)
      const names = el('div')
      names.append(el('div', 'rb-name', PERKS[id].name), q.level)
      top.append(names)
      const foot = el('div', 'rb-foot', `<div class="rb-cost"><i>${FX_ICONS.token}</i><span>${PERKS[id].cost}</span></div>`)
      const cost = foot.firstChild
      const buy = button('fx-btn green', '', () => feedback(prog.buyPerk(id), card, 6))
      foot.append(buy)
      card.append(top, q.now, q.sub, foot)
      grid.append(card)
      return { id, c, q, buy, cost }
    })
    body.append(bar, grid)
  },
  render() {
    tokenCount.textContent = prog.tokens()
    for (const { id, c, q, buy, cost } of perkCards) {
      const l = prog.perkLevel(id)
      const max = l >= PERKS[id].max
      const n = max ? l : l + 1
      q.level.textContent = id === 'auto' ? (max ? 'UNLOCKED' : 'LOCKED') : `LV ${l}/${PERKS[id].max}`
      q.now.innerHTML = max ? `<b class="up">${c.value(l)}</b>` : `<b>${c.value(l)}</b><em>▶</em><b class="up">${c.value(n)}</b>`
      q.sub.textContent = max && id !== 'auto' ? 'Maxed out' : c.sub(l, n)
      cost.style.visibility = max ? 'hidden' : ''
      buy.disabled = max
      buy.classList.toggle('dim', max || prog.tokens() < PERKS[id].cost)
      buy.innerHTML = max ? 'MAXED' : `<i>${FX_ICONS.arrowUp}</i>UPGRADE`
    }
  },
})

// --- Rebirth ---------------------------------------------------------------------------------
let rb = null
export const rebirthWindow = createWindow('rebirth', {
  title: 'REBIRTH',
  icon: FX_ICONS.rebirth,
  cls: 'fx-rebirth',
  build(body) {
    const box = el('div', 'rw')
    const count = el('div', 'rw-count')
    const bar = el('div', 'rw-bar', '<span></span><b></b>')
    const go = button('fx-btn green rw-go', 'REBIRTH', () => {
      if (!prog.doRebirth()) {
        sfx.error()
        replay(go, 'ms-shake')
        return
      }
      sfx.win(3)
      replay(count, 'ms-bought')
    })
    const auto = button('fx-btn blue', '', () => {
      sfx.click()
      prog.setAutoRebirth(!prog.autoRebirthOn())
    })
    const shop = button('fx-btn purple', `<i>${FX_ICONS.token}</i>REBIRTH SHOP`, () => {
      rebirthWindow.close()
      rebirthShopWindow.open()
    })
    const row = el('div', 'rw-row')
    row.append(auto, shop)
    box.append(
      count,
      el('div', 'rw-gain', `<span><i>${FX_ICONS.token}</i>+${REBIRTH.tokens} Rebirth Token</span><span><i>${ICONS.magnet}</i>Unlocks stronger magnets</span>`),
      bar,
      el('div', 'rw-warn', 'Rebirth resets your money to $0. Magnets, upgrades, pets, crew and your bag stay.'),
      go,
      row,
    )
    body.append(box)
    rb = { count, fill: bar.firstChild, text: bar.lastChild, go, auto }
  },
  render() {
    const cost = prog.rebirthCost()
    rb.count.textContent = `Rebirth ${getRebirths()} → ${getRebirths() + 1}`
    rb.fill.style.width = `${Math.min(1, getMoney() / cost) * 100}%`
    rb.text.textContent = `${formatMoney(getMoney())} / ${formatMoney(cost)}`
    rb.go.classList.toggle('dim', !prog.canRebirth())
    rb.auto.hidden = !prog.perkLevel('auto')
    rb.auto.textContent = `AUTO REBIRTH: ${prog.autoRebirthOn() ? 'ON' : 'OFF'}`
  },
})
