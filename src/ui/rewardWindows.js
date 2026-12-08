// REBIRTH, WELCOME BACK (offline earnings), DAILY LOGIN and PLAYTIME GIFTS (+ Daily Bounties).
// Logic: progression.js (rebirth) and ./rewards.js (everything else).
import { canWatchForReward, watchForReward } from '../ads.js'
import { AD_REWARD, MAGNETS, MUTATIONS_INFO, REBIRTH, REWARDS } from '../config.js'
import { sfx } from '../fishing/audio.js'
import { ICONS } from '../fishing/icons.js'
import { ITEM_BY_ID, RARITIES, formatMoney } from '../fishing/items.js'
import { thumbnail } from '../fishing/hud.js'
import { getMoney, getRebirths } from '../economy.js'
import { addMoney } from '../fishing/save.js'
import * as prog from '../progression.js'
import { FX_ICONS, potionIcon } from '../shop/featureIcons.js'
import { rebirthShopWindow } from '../shop/upgradeShop.js'
import { btn, createFrame, el, esc, flashMsg, fmtLong, fmtTime, ot, replay } from './frame.js'
import { UI_ICONS } from './icons.js'
import * as rw from './rewards.js'

// --- Reward art: what a reward entry looks like on a card -----------------------------------------
const potionText = (p) => (p.effect === 'luck2' ? '2x LUCK' : p.effect === 'luck4' ? '4x LUCK' : `${MUTATIONS_INFO[p.effect]?.label || ''}`.toUpperCase())
// main: only the headline (the item, else the potion, else the cash), for cards whose art shows the extras.
export function rewardLabel(r, main = false) {
  const parts = []
  if (r.item) parts.push(`${r.mutation ? `${MUTATIONS_INFO[r.mutation].label} ` : ''}${ITEM_BY_ID[r.item].name}`)
  if (r.money) parts.push(formatMoney(rw.scaledMoney(r.money)))
  if (r.potion) {
    const p = rw.potionDef(r.potion)
    parts.push(`${potionText(p)} ${p.minutes}m`)
  }
  return main ? (r.item ? parts[0] : r.potion ? `${potionText(rw.potionDef(r.potion))} ${rw.potionDef(r.potion).minutes} MIN` : parts[0]) : parts.join(' + ')
}
// The big picture of a reward: the item, else the potion, else the cash.
function rewardArt(r, { pills = true } = {}) {
  const art = el('div', 'rart')
  if (r.item) {
    const it = ITEM_BY_ID[r.item]
    const img = new Image()
    img.alt = ''
    img.draggable = false
    img.src = thumbnail(r.item, r.mutation || '')
    art.append(img)
    if (pills) {
      const row = el('div', 'rart-pills')
      const rr = RARITIES[it.rarity]
      const p = el('span', 'rpill', ot(rr.label))
      p.style.setProperty('--rc', rr.color)
      p.style.setProperty('--rd', rr.dark)
      row.append(p)
      if (r.mutation) {
        const m = el('span', 'rpill mut', ot(MUTATIONS_INFO[r.mutation].label.toUpperCase()))
        m.style.setProperty('--rc', MUTATIONS_INFO[r.mutation].color)
        m.style.setProperty('--rd', '#14203a')
        row.append(m)
      }
      art.append(row)
    }
    if (r.money && pills) art.append(el('span', 'rart-extra uo', `<i>${ICONS.cash}</i>+${formatMoney(rw.scaledMoney(r.money))}`))
  } else if (r.potion) {
    const p = rw.potionDef(r.potion)
    art.append(el('i', 'rart-icon', potionIcon(p.color)), el('span', 'rart-tag uo', potionText(p)))
    if (r.money && pills) art.append(el('span', 'rart-extra uo', `<i>${ICONS.cash}</i>+${formatMoney(rw.scaledMoney(r.money))}`))
  } else {
    art.append(el('i', 'rart-icon cash', ICONS.cash))
  }
  return art
}
// "+ $100", "+ Shopping Cart" ... as a toast-like line.
const gotText = (got) =>
  got
    .map((g) => (g.type === 'money' ? `+${formatMoney(g.n)}` : g.type === 'item' ? `+${g.c.name}` : `+${potionText(g.p)} potion (${g.p.minutes}m)`))
    .join('  ')

// --- REBIRTH ---------------------------------------------------------------------------------------
let rb = null
export const rebirthWin = createFrame('rebirth', {
  title: 'REBIRTH',
  icon: FX_ICONS.rebirth,
  theme: 'purple',
  size: 'small',
  build(body) {
    const warn = el('div', 'rbw-warn uo', 'Rebirthing resets your Cash')
    const box = el('div', 'rbw-box')
    const name = el('div', 'rbw-name uo')
    const tok = el('div', 'rbw-tok uo', `<i>${FX_ICONS.token}</i><span></span>`)
    const bar = el('div', 'rbw-bar', '<span></span><b class="uo"></b>')
    box.append(tok, name, bar)
    const gains = el('div', 'rbw-gains')
    const go = btn('ubtn green big', '', () => {
      if (!prog.doRebirth()) {
        sfx.error()
        replay(go, 'uw-shake')
        return
      }
      sfx.win(3)
      replay(name, 'uw-bump')
      flashMsg(body, `Rebirth ${getRebirths()}! +${REBIRTH.tokens} token`, 'good')
    }, false)
    const shop = btn('ubtn purple big', `<i>${FX_ICONS.token}</i>${ot('SHOP')}`, () => {
      rebirthWin.close()
      rebirthShopWindow.open()
    })
    const row = el('div', 'rbw-row')
    row.append(go, shop)
    const auto = btn('ubtn grey small rbw-auto', '', () => prog.setAutoRebirth(!prog.autoRebirthOn()))
    const keep = el('div', 'rbw-keep', 'Magnets, upgrades, pets, crew, floors and your bag stay.')
    body.append(warn, box, gains, row, auto, keep)
    rb = { name, tok, fill: bar.firstChild, text: bar.lastChild, gains, go, auto }
  },
  render() {
    const n = getRebirths()
    const cost = prog.rebirthCost()
    const money = getMoney()
    const maxed = n >= REBIRTH.max
    rb.name.textContent = maxed ? 'Max Rebirth' : `Rebirth ${n + 1}`
    rb.tok.querySelector('span').textContent = prog.tokens()
    rb.fill.style.width = `${Math.min(1, money / cost) * 100}%`
    rb.text.textContent = `${formatMoney(money)} / ${formatMoney(cost)}`
    const unlocks = MAGNETS.list.filter((m) => m.rebirth === n + 1).length
    const sig = `${n}|${unlocks}`
    if (rb.gains.dataset.sig !== sig) {
      rb.gains.dataset.sig = sig
      rb.gains.innerHTML = ''
      const gain = (icon, val, lb) => rb.gains.append(el('div', 'rbw-gain', `<i>${icon}</i><b class="uo">${val}</b><span>${lb}</span>`))
      gain(FX_ICONS.token, `+${REBIRTH.tokens}`, 'Rebirth Token')
      gain(ICONS.cash, `x${REBIRTH.growth}`, 'Gift Cash')
      if (unlocks) gain(ICONS.magnet, `+${unlocks}`, unlocks > 1 ? 'Magnets' : 'Magnet')
      gain(FX_ICONS.clover, 'Perks', 'Rebirth Shop')
    }
    const can = prog.canRebirth()
    rb.go.innerHTML = ot(maxed ? 'MAXED' : 'REBIRTH')
    rb.go.classList.toggle('dim', !can)
    rb.auto.hidden = !prog.perkLevel('auto')
    rb.auto.innerHTML = ot(`AUTO REBIRTH: ${prog.autoRebirthOn() ? 'ON' : 'OFF'}`)
  },
})

// --- WELCOME BACK ------------------------------------------------------------------------------------
let wb = null
let earned = 0
let boosted = false
let adUsed = false // the rewarded ad, once per window
let adBusy = false
export const welcomeWin = createFrame('welcome', {
  title: 'WELCOME BACK!',
  icon: FX_ICONS.clock,
  theme: 'sky',
  size: 'small',
  build(body) {
    const title = el('div', 'wb-title uo', 'OFFLINE EARNINGS')
    const amt = el('div', 'wb-amt', `<i class="wb-cash">${ICONS.cash}</i><b class="uo"></b>`)
    const note = el('div', 'wb-note uo')
    const x10 = btn('ubtn pink big', '', () => {
      if (boosted) return
      const extra = rw.boostOffline(earned)
      if (!extra) {
        sfx.error()
        replay(x10, 'uw-shake')
        return flashMsg(body, `You need ${formatMoney(rw.offlineBoostPrice(earned))} for that.`, 'bad')
      }
      boosted = true
      sfx.coins(14)
      replay(amt, 'uw-bump')
      welcomeWin.refresh()
    }, false)
    const claim = btn('ubtn green big', ot('Claim!'), () => {
      sfx.coins(8)
      welcomeWin.close()
    }, false)
    const ad = btn('ubtn blue big', ot('Watch ad: X2'), () => {
      if (adUsed || adBusy) return
      adBusy = true
      welcomeWin.refresh()
      watchForReward(AD_REWARD.placement).then((result) => {
        adBusy = false
        if (result === 'ok') {
          adUsed = true
          addMoney(earned)
          sfx.coins(14)
          replay(amt, 'uw-bump')
        } else flashMsg(body, 'No reward this time. Try again later.', 'bad')
        welcomeWin.refresh()
      })
    }, false)
    const row = el('div', 'wb-row')
    row.append(x10, ad, claim)
    body.append(el('div', 'wb-rays'), title, amt, note, row)
    wb = { amt, note, x10, ad }
  },
  render() {
    const shown = boosted ? earned * REWARDS.offlineTimes : earned
    wb.amt.querySelector('b').textContent = formatMoney(shown)
    wb.note.textContent = `Offline, your crew earns less (up to ${prog.offlineHours()} h).`
    const price = rw.offlineBoostPrice(earned)
    wb.x10.hidden = boosted
    wb.x10.innerHTML = `<span class="ubtn-tag"><i>${ICONS.cash}</i>${formatMoney(price)}</span>${ot(`Claim X${REWARDS.offlineTimes}`)}`
    wb.x10.classList.toggle('dim', getMoney() < price)
    wb.ad.hidden = adUsed || !canWatchForReward()
    wb.ad.classList.toggle('dim', adBusy)
  },
  onOpen(body, amount) {
    adUsed = false
    earned = amount || 0
    boosted = false
  },
})
// The crew's offline pay is already in the wallet; this shows it (and offers x10).
export function showWelcome(amount) {
  if (!(amount > 0)) return
  if (welcomeWin.isOpen) {
    earned += amount
    return welcomeWin.refresh()
  }
  if (!welcomeWin.open(amount)) setTimeout(() => showWelcome(amount), 1500) // another window is open
}

// --- DAILY LOGIN ----------------------------------------------------------------------------------------
const DAY_THEMES = ['green', 'gold', 'teal', 'red', 'purple', 'blue']
let dl = null
export const dailyWin = createFrame('daily', {
  title: 'DAILY LOGIN',
  icon: UI_ICONS.calendar,
  theme: 'red',
  size: 'big',
  tick: true,
  build(body) {
    const grid = el('div', 'dl-grid')
    const cards = REWARDS.daily.map((r, i) => {
      const jack = i === REWARDS.daily.length - 1
      const c = el('div', `dl-card ${jack ? 'jackpot' : DAY_THEMES[i % DAY_THEMES.length]}`)
      c.append(el('div', 'dl-day uo', `Day ${i + 1}`))
      if (jack) {
        c.append(el('div', 'dl-ribbon uo', 'JACKPOT!'), el('div', 'dl-dots'), el('div', 'dl-streak uo', `${REWARDS.daily.length} days in a row!`))
      }
      if (i === 1) c.append(el('div', 'dl-ribbon special uo', 'SPECIAL!'))
      const extra = r.jackpot && r.potion && r.item ? ` + ${potionText(rw.potionDef(r.potion))} ${rw.potionDef(r.potion).minutes} MIN` : ''
      c.append(rewardArt(r), el('div', 'dl-label uo', esc(rewardLabel(r, true) + extra)), el('i', 'dl-state'))
      grid.append(c)
      return c
    })
    const foot = el('div', 'dl-foot')
    const claim = btn('ubtn green huge', '', () => {
      rw.claimDaily((got, why) => {
        if (!got) {
          sfx.error()
          return flashMsg(body, why === 'offline' ? 'Reconnecting... try again in a moment.' : 'Nothing to claim yet.', 'bad')
        }
        sfx.win(2)
        flashMsg(body, gotText(got), 'good')
      })
    }, false)
    const info = el('div', 'dl-info')
    foot.append(claim, info)
    body.append(grid, foot)
    dl = { cards, claim, info }
  },
  render() {
    const d = rw.daily()
    const open = rw.dailyClaimable()
    dl.cards.forEach((c, i) => {
      const claimed = d.claimed.includes(i)
      const ready = !claimed && i < d.unlocked
      c.classList.toggle('claimed', claimed)
      c.classList.toggle('ready', ready && i === open)
      c.classList.toggle('locked', i >= d.unlocked)
      const st = c.querySelector('.dl-state')
      const want = claimed ? 'check' : i >= d.unlocked ? 'lock' : ''
      if (st.dataset.s !== want) {
        st.dataset.s = want
        st.innerHTML = want ? UI_ICONS[want] : ''
      }
      const dots = c.querySelector('.dl-dots')
      if (dots) dots.innerHTML = REWARDS.daily.map((_, k) => `<span class="${d.claimed.includes(k) ? 'on' : ''}"></span>`).join('')
    })
    dl.claim.innerHTML = ot(open >= 0 ? `CLAIM DAY ${open + 1}` : 'CLAIMED')
    dl.claim.classList.toggle('dim', open < 0)
    const nextDay = Math.min(REWARDS.daily.length, d.unlocked + 1)
    dl.info.innerHTML =
      open >= 0
        ? `<b class="uo">Day ${open + 1} is ready!</b><span><i>${FX_ICONS.clock}</i>Next day in ${fmtLong(d.nextIn)}</span>`
        : `<b class="uo">Come back tomorrow for Day ${d.claimed.length >= REWARDS.daily.length ? 1 : nextDay}!</b><span><i>${FX_ICONS.clock}</i>Next day in ${fmtLong(d.nextIn)}</span>`
  },
})

// --- PLAYTIME GIFTS + BOUNTIES --------------------------------------------------------------------------
let gf = null
let gTab = 'gifts'
const giftTitle = (s) => (s >= 3600 ? `${s / 3600} HOUR${s > 3600 ? 'S' : ''}` : `${Math.round(s / 60)} MIN`)
export const giftsWin = createFrame('gifts', {
  title: 'PLAYTIME GIFTS',
  icon: UI_ICONS.target,
  theme: 'coral',
  size: 'big',
  tick: true,
  build(body) {
    const tabs = el('div', 'uw-tabs gf-tabs')
    const tB = btn('utab dark', `<i>${UI_ICONS.target}</i>${ot('BOUNTIES')}<span class="ubadge uo hide"></span>`, () => setTab('bounties'))
    const tG = btn('utab dark', `<i>${UI_ICONS.gift}</i>${ot('GIFTS')}<span class="gf-pips"></span>`, () => setTab('gifts'))
    const hint = el('div', 'gf-hint')
    const reset = el('div', 'gf-reset uo')
    tabs.append(tB, tG, hint, el('div', 'uw-grow'), reset)
    const grid = el('div', 'gf-grid')
    const cards = REWARDS.gifts.map((g, i) => {
      const c = el('div', `gf-card${g.best ? ' best' : ''}`)
      if (g.best) c.append(el('div', 'gf-best uo', 'BEST'))
      const claim = btn('ubtn green', '', () => {
        const got = rw.claimGift(i)
        if (!got) return sfx.error()
        sfx.win(1)
        replay(c, 'uw-bump')
        flashMsg(body, gotText(got), 'good')
      }, false)
      c.append(el('div', 'gf-top uo'), rewardArt(g, { pills: false }), el('div', 'gf-label uo', esc(rewardLabel(g))), claim)
      grid.append(c)
      return { c, claim, top: c.querySelector('.gf-top') }
    })
    const bounties = el('div', 'bt-list')
    const rows = REWARDS.bounties.map((b) => {
      const row = el('div', 'bt-row')
      const claim = btn('ubtn green', '', () => {
        const got = rw.claimBounty(b.id)
        if (!got) return sfx.error()
        sfx.win(1)
        flashMsg(body, gotText(got), 'good')
      }, false)
      row.append(
        el('div', 'bt-txt', `<b class="uo"></b><div class="bt-bar"><span></span><em class="uo"></em></div>`),
        el('div', 'bt-reward', `<span>Reward</span><b class="uo">${esc(rewardLabel(b.reward))}</b>`),
        claim,
      )
      bounties.append(row)
      return { row, claim, b }
    })
    body.append(tabs, grid, bounties)
    gf = { tB, tG, hint, reset, grid, cards, bounties, rows }
    function setTab(t) {
      gTab = t
      giftsWin.refresh()
    }
  },
  render() {
    gf.tB.classList.toggle('on', gTab === 'bounties')
    gf.tG.classList.toggle('on', gTab === 'gifts')
    gf.grid.hidden = gTab !== 'gifts'
    gf.bounties.hidden = gTab !== 'bounties'
    gf.reset.innerHTML = `<i>${FX_ICONS.clock}</i>New in ${fmtLong(rw.nextDayIn())}`
    gf.hint.textContent = gTab === 'gifts' ? 'Your time adds up all day: leave and come back, it keeps counting!' : 'Finish bounties today for extra rewards.'
    const bReady = rw.bountiesReady()
    const bBadge = gf.tB.querySelector('.ubadge')
    bBadge.textContent = bReady
    bBadge.classList.toggle('hide', !bReady)
    gf.tG.querySelector('.gf-pips').innerHTML = `<b>${rw.giftsReady()}</b>`
    if (gTab === 'gifts') {
      gf.cards.forEach(({ c, claim, top }, i) => {
        const s = rw.giftState(i)
        c.classList.toggle('ready', s === 'ready')
        c.classList.toggle('claimed', s === 'claimed')
        c.classList.toggle('locked', typeof s === 'number')
        top.textContent = s === 'ready' ? 'READY!' : s === 'claimed' ? 'CLAIMED' : giftTitle(REWARDS.gifts[i].at)
        claim.innerHTML = s === 'ready' ? ot('CLAIM!') : s === 'claimed' ? `<i>${UI_ICONS.check}</i>${ot('DONE')}` : `<i>${typeof s === 'number' && s > 900 ? UI_ICONS.lock : FX_ICONS.clock}</i>${ot(fmtTime(s))}`
        claim.classList.toggle('wait', s !== 'ready')
      })
    } else {
      for (const { row, claim, b } of gf.rows) {
        const s = rw.bounty(b)
        row.classList.toggle('done', s.done)
        row.classList.toggle('claimed', s.claimed)
        row.querySelector('.bt-txt b').textContent = b.kind === 'sell' ? `${b.label} ${formatMoney(s.goal)}` : b.label
        row.querySelector('.bt-bar span').style.width = `${(s.have / s.goal) * 100}%`
        row.querySelector('.bt-bar em').textContent = b.kind === 'sell' ? `${formatMoney(s.have)} / ${formatMoney(s.goal)}` : `${s.have} / ${s.goal}`
        claim.innerHTML = s.claimed ? `<i>${UI_ICONS.check}</i>${ot('DONE')}` : ot('CLAIM!')
        claim.classList.toggle('wait', !s.done || s.claimed)
      }
    }
  },
  onOpen(body, which) {
    if (which) gTab = which
  },
})

