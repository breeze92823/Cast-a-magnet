import './hud.css'
import { AmbientLight, DirectionalLight, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer, Box3, Vector3 } from 'three'
import { ICONS } from './icons.js'
import { INDEX_TOTAL, ITEMS, MUTATIONS, RARITIES, buildItemModel, formatKg, formatMoney } from './items.js'
import { MUTATIONS_INFO } from '../config.js'
import { FX_ICONS, potionIcon } from '../shop/featureIcons.js'
import { discoveredCount, isDiscovered, tutorialDone } from './save.js'
import { sfx } from './audio.js'
import * as bloxity from '../bloxity.js'
import { bag as bagWin, setBagDeps } from '../ui/bagWindow.js'
import { dailyWin, giftsWin } from '../ui/rewardWindows.js'
import { UI_ICONS } from '../ui/icons.js'
import * as rewards from '../ui/rewards.js'

// The fishing HUD, laid out like the reference: BASE / SELL on top, the
// tutorial line, Catch of the Hour, money pill, Index / Shop, Luck panel, Bag,
// weather; and per phase the charge meter, depth meter + dive luck + gate pops,
// weight vs magnet, the reel bar and the catch card. `data-phase` on the root
// decides what shows (hud.css).

function h(tag, cls, html) {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (html != null) e.innerHTML = html
  return e
}
// Outlined text; gradient variant keeps a stroked copy behind it.
const ot = (text, cls = '') => `<span class="o ${cls}">${text}</span>`
const gt = (text, grad) => `<span class="g ${grad}" data-t="${text}">${text}</span>`
function setG(el, text) {
  el.textContent = text
  el.dataset.t = text
}

const touchUI = () => document.body.classList.contains('touch-ui')

export function createHud(actions) {
  const root = h('div', 'fh')
  root.dataset.phase = 'free'
  document.body.appendChild(root)

  // Reserved Boxity areas: a full-width toolbar pushes the top bar down; the
  // left column starts under the toolbar + chat.
  bloxity.onReservedAreas((areas) => {
    let top = 0
    let left = 0
    for (const a of areas) {
      if (a.top < 8 && a.width > window.innerWidth * 0.6) top = Math.max(top, a.top + a.height) // the toolbar row only
      if (a.left < 120) left = Math.max(left, a.top + a.height)
    }
    root.style.setProperty('--res-top', `${top}px`)
    root.style.setProperty('--res-left', `${left}px`)
  })

  const vignette = h('div', 'vignette')
  const pops = h('div', 'pops')
  root.append(vignette, pops)

  // --- Lobby ----------------------------------------------------------------------
  const lobby = h('div', 'lobby')
  const topbar = h('div', 'topbar')
  const baseBtn = h('button', 'bigbtn base', `<span>${ot('BASE')}</span>`)
  const sellBtn = h('button', 'bigbtn sell', `<span>${ot('SELL')}</span>`)
  const skipBtn = h('button', 'skip', 'Skip tutorial')
  topbar.append(baseBtn, sellBtn, skipBtn)
  const side = h('div', 'side')
  const indexBtn = h('button', 'iconbtn', `<div class="ic">${ICONS.book}</div>${ot('Index', 'lb')}`)
  const shopBtn = h('button', 'iconbtn', `<div class="ic">${ICONS.basket}</div>${ot('Shop', 'lb')}`)
  const rebirthBtn = h('button', 'iconbtn rebirth', `<div class="ic">${FX_ICONS.rebirth}</div>${ot('Rebirth', 'lb')}`)
  side.append(indexBtn, shopBtn, rebirthBtn)
  const luck = h(
    'div',
    'luck',
    `<div class="luck-main"><div class="ic">${ICONS.clover}</div><div class="luck-txt">${gt('LUCK', 'g-green luck-lb')}${ot('x1', 'luck-val')}</div></div>
     <div class="luck-line"></div>
     <div class="luck-boosts"><div class="boost">${ICONS.magnet}${ot('x1', 'bm')}</div><div class="boost">${ICONS.clover}${ot('x1', 'bc')}</div><div class="boost bpw hide">${FX_ICONS.paw}${ot('x1', 'bp')}</div></div>
     <div class="potions"></div>`,
  )
  const bagBtn = h('button', 'bag iconbtn', `<div class="ic">${ICONS.bag}</div>${ot('Bag', 'lb')}<span class="badge o hide">0</span>`)
  const weather = h(
    'div',
    'weather',
    `<div class="weather-txt">${ot('Snowstorm', 'weather-name')}${ot('Ends in 5:00', 'weather-time')}${ot('+5% Frozen', 'weather-buff')}</div><div class="ic">${ICONS.cloud}</div>`,
  )
  const dockbar = h('div', 'dockbar')
  const crewBtn = h('button', 'iconbtn', `<div class="ic">${FX_ICONS.crew}</div>${ot('Crew', 'lb')}`)
  const petsBtn = h('button', 'iconbtn', `<div class="ic">${FX_ICONS.dog}</div>${ot('Pets', 'lb')}`)
  dockbar.append(crewBtn, bagBtn, petsBtn)
  // Top-right: Playtime Gifts / Bounties and the Daily Login calendar (src/ui/).
  const rewardsBar = h('div', 'rewardsbar')
  const giftsBtn = h('button', 'iconbtn gifts', `<div class="ic">${UI_ICONS.target}</div>${ot('Gifts', 'lb')}<span class="badge o hide">0</span>`)
  const dailyBtn = h('button', 'iconbtn daily', `<div class="ic">${UI_ICONS.calendar}</div>${ot('Daily', 'lb')}<span class="badge o hide">!</span>`)
  rewardsBar.append(giftsBtn, dailyBtn)
  lobby.append(topbar, side, luck, dockbar, weather, rewardsBar)
  root.append(lobby)

  const tip = h('div', 'tip o hide')
  root.append(tip)

  const coh = h(
    'div',
    'coh',
    `<div class="coh-title"><span class="g g-yellow" data-t="CATCH OF THE HOUR">CATCH OF THE HOUR</span>${ot('60:00', 'coh-time')}</div><div class="coh-sub o"></div>`,
  )
  root.append(coh)

  const money = h('div', 'money', `<div class="money-icon">${ICONS.cash}</div><div class="money-pill">${ot('$0')}</div>`)
  root.append(money)

  // --- Charge ------------------------------------------------------------------------
  const charge = h(
    'div',
    'charge',
    `${ot('1.00x', 'charge-val')}<div class="charge-bar"><div class="charge-cap"></div><div class="charge-fill"></div>
      <div class="charge-seg" style="top:25%"></div><div class="charge-seg" style="top:50%"></div><div class="charge-seg" style="top:75%"></div></div>
      ${ot('Hold and release to cast', 'charge-hint')}`,
  )
  root.append(charge)
  const chargeVal = charge.querySelector('.charge-val')
  const chargeFill = charge.querySelector('.charge-fill')
  const chargeHint = charge.querySelector('.charge-hint')

  // --- Dive --------------------------------------------------------------------------
  const dive = h(
    'div',
    'dive',
    `<div class="depth"><div class="depth-bar"><div class="depth-fill"></div></div>${ot('0m', 'depth-m')}${ot('Max 40m', 'depth-max')}</div>
     <div class="diveluck"><div class="diveluck-lb"><div class="ic">${ICONS.clover}</div>${gt('Luck', 'g-yellow')}</div>${ot('1.00x', 'diveluck-val')}</div>`,
  )
  root.append(dive)
  const depthFill = dive.querySelector('.depth-fill')
  const depthM = dive.querySelector('.depth-m')
  const depthMax = dive.querySelector('.depth-max')
  const diveLuck = dive.querySelector('.diveluck-val')

  // --- Weight vs magnet ----------------------------------------------------------------
  const vs = h(
    'div',
    'vs',
    `<div class="vs-row">
       <div class="vs-side">${ot('Weight', 'vs-lb')}<div class="vs-val"><div class="ic">${ICONS.weight}</div>${ot('0 KG', 'vs-kg')}</div></div>
       ${ot('vs', 'vs-x')}
       <div class="vs-side">${ot('Magnet', 'vs-lb')}<div class="vs-val"><div class="ic">${ICONS.magnet}</div><span class="g g-blue vs-mag" data-t="25 KG">25 KG</span></div></div>
     </div>
     <div class="vs-status"><span class="g g-green" data-t="EASY">EASY</span></div>`,
  )
  root.append(vs)
  const vsKg = vs.querySelector('.vs-kg')
  const vsMag = vs.querySelector('.vs-mag')
  const vsStatus = vs.querySelector('.vs-status')

  // --- Reel ----------------------------------------------------------------------------
  const reelTap = h('div', 'reeltap')
  root.append(reelTap)
  const reel = h(
    'div',
    'reel',
    `<div class="reel-labels">${gt('Treasure', 'g-green')}${gt('Lost', 'g-red')}</div>
     <div class="reel-bar"><div class="reel-knob">${ICONS.magnet}</div></div>
     <div class="reel-hint"><span class="g g-green" data-t="Tap Click / Space fast!">Tap Click / Space fast!</span></div>`,
  )
  root.append(reel)
  const knob = reel.querySelector('.reel-knob')
  const reelHint = reel.querySelector('.reel-hint .g')

  // --- Card ------------------------------------------------------------------------------
  const cardWrap = h('div', 'card-wrap')
  root.append(cardWrap)

  // --- Touch: hold to cast ----------------------------------------------------------------
  const castBtn = h('button', 'castbtn', `<div class="ic">${ICONS.magnet}</div>${ot('CAST')}`)
  root.append(castBtn)

  const flash = h('div', 'flash')
  root.append(flash)

  // --- Wiring ------------------------------------------------------------------------------
  const press = (el, fn) =>
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      e.stopPropagation()
      sfx.click()
      fn(e)
    })
  press(baseBtn, () => actions.base())
  press(sellBtn, () => actions.sell())
  press(skipBtn, () => actions.skipTutorial())
  press(indexBtn, () => openIndex())
  press(shopBtn, () => actions.shop())
  press(rebirthBtn, () => actions.rebirth())
  press(crewBtn, () => actions.crew())
  press(petsBtn, () => actions.pets())
  press(bagBtn, () => bagWin.open())
  press(giftsBtn, () => giftsWin.open(rewards.giftsReady() || !rewards.bountiesReady() ? 'gifts' : 'bounties'))
  press(dailyBtn, () => dailyWin.open())
  setBagDeps({ openShop: () => actions.shop() })
  // Badges: gifts / bounties ready, a Daily day to claim.
  function rewardBadges() {
    const n = rewards.giftsReady() + rewards.bountiesReady()
    const gb = giftsBtn.querySelector('.badge')
    if (gb.textContent !== String(n)) gb.textContent = n
    gb.classList.toggle('hide', !n)
    giftsBtn.classList.toggle('ready', n > 0)
    const d = rewards.dailyClaimable() >= 0
    dailyBtn.querySelector('.badge').classList.toggle('hide', !d)
    dailyBtn.classList.toggle('ready', d)
  }
  rewards.onRewards(rewardBadges)
  rewardBadges()
  // Once per session: a returning player with a Daily day to claim sees the calendar.
  setTimeout(() => {
    if (tutorialDone() && rewards.dailyClaimable() >= 0 && root.dataset.phase === 'free') dailyWin.open()
  }, 6000)
  castBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    e.stopPropagation()
    castBtn.classList.add('held')
    try {
      castBtn.setPointerCapture(e.pointerId)
    } catch {
      // Ignore.
    }
    actions.castDown()
  })
  const castUp = (e) => {
    if (!castBtn.classList.contains('held')) return
    e.preventDefault()
    castBtn.classList.remove('held')
    actions.castUp()
  }
  castBtn.addEventListener('pointerup', castUp)
  castBtn.addEventListener('pointercancel', castUp)
  reelTap.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    e.stopPropagation()
    actions.tap()
  })

  // --- Panels -----------------------------------------------------------------------------
  let panel = null
  function closePanel() {
    panel?.remove()
    panel = null
  }
  function openPanel(title, fill, foot) {
    closePanel()
    sfx.pop()
    const back = h('div', 'panel-back')
    const p = h('div', 'panel')
    const head = h('div', 'panel-head', `${ot(title)}`)
    const close = h('button', 'panel-close', ot('X'))
    head.append(close)
    const body = h('div', 'panel-body')
    p.append(head, body)
    if (foot) p.append(foot)
    back.append(p)
    root.append(back)
    panel = back
    back.addEventListener('pointerdown', (e) => {
      if (e.target === back) closePanel()
    })
    press(close, closePanel)
    fill(body)
  }
  function slot(item, mutation, stats, known = true) {
    const r = RARITIES[item.rarity]
    const s = h('div', `slot${known ? '' : ' unknown'}`)
    s.style.setProperty('--rc', r.color)
    s.style.setProperty('--rd', r.dark)
    const img = new Image()
    img.alt = ''
    img.src = thumbnail(item.id, mutation)
    s.append(img, h('div', 'nm o', known ? `${mutation ? `${MUTATIONS_INFO[mutation].label} ` : ''}${item.name}` : '???'), h('div', 'st o', stats))
    return s
  }
  function openIndex() {
    const foot = h('div', 'panel-foot', ot(`${discoveredCount()} / ${INDEX_TOTAL} discovered`))
    // One page per mutation (all of them at once would render 224 thumbnails).
    openPanel('Index', (body) => {
      const tabs = h('div', 'index-tabs')
      const page = h('div', 'index-page')
      const show = (mut) => {
        page.textContent = ''
        for (const it of ITEMS) {
          const known = isDiscovered(it.id, mut)
          page.append(slot(it, mut, known ? `1 in ${it.odds.toLocaleString()}` : RARITIES[it.rarity].label, known))
        }
        tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.m === mut))
      }
      for (const mut of MUTATIONS) {
        const tab = h('button', 'index-tab o', mut ? MUTATIONS_INFO[mut].label : 'Normal')
        tab.dataset.m = mut
        tab.style.setProperty('--mc', mut ? MUTATIONS_INFO[mut].color : '#d9e2ea')
        tab.addEventListener('click', () => {
          sfx.click()
          show(mut)
        })
        tabs.append(tab)
      }
      body.append(tabs, page)
      show('')
    }, foot)
  }

  // --- API ------------------------------------------------------------------------------------
  let lastMoney = null
  let popSide = 0
  return {
    root,
    setPhase(p) {
      if (root.dataset.phase === p) return
      root.dataset.phase = p
      if (p !== 'ready' && p !== 'free') closePanel()
      if (p !== 'charging') castBtn.classList.remove('held')
    },
    get phase() {
      return root.dataset.phase
    },
    setTouch(on) {
      if (root.classList.contains('touch') === on && chargeHint.dataset.set) return
      chargeHint.dataset.set = '1'
      root.classList.toggle('touch', on)
      chargeHint.textContent = on ? 'Release CAST to throw' : 'Hold and release to cast'
      setG(reelHint, on ? 'Tap the screen fast!' : 'Tap Click / Space fast!')
    },
    setMoney(n) {
      money.querySelector('.money-pill .o').textContent = formatMoney(n)
      if (lastMoney !== null && n !== lastMoney) {
        money.classList.remove('bump')
        void money.offsetWidth
        money.classList.add('bump')
      }
      lastMoney = n
    },
    setBagCount(n) {
      const b = bagBtn.querySelector('.badge')
      b.textContent = n
      b.classList.toggle('hide', !n)
    },
    // total, then its parts: the magnet, the Luck upgrade, pets, the potion; boosts = the
    // running potions [[effect, seconds]].
    setLuck(total, magnetLuck, upgrade, pets, potion, boosts) {
      const x = (n) => `x${n < 1000 ? +n.toFixed(2) : formatMoney(n).slice(1)}`
      luck.querySelector('.luck-val').textContent = x(total)
      luck.querySelector('.bm').textContent = x(magnetLuck)
      luck.querySelector('.bc').textContent = x(upgrade)
      luck.querySelector('.bp').textContent = x(pets)
      luck.querySelector('.bpw').classList.toggle('hide', pets <= 1)
      const row = luck.querySelector('.potions')
      const html = boosts
        .map(([effect, s]) => {
          const isLuck = effect.startsWith('luck')
          const color = isLuck ? (effect === 'luck4' ? '#c47bff' : '#7dea5c') : MUTATIONS_INFO[effect]?.color
          const time = `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
          return `<div class="boost">${potionIcon(color)}${ot(isLuck ? `x${effect.slice(4)}` : 'x3', 'bx')}${ot(time, 'bt')}</div>`
        })
        .join('')
      if (row.dataset.html !== html) {
        row.innerHTML = html
        row.dataset.html = html
      }
    },
    // Tutorial line: text or null. Hides the Skip button with it.
    setTip(text) {
      tip.classList.toggle('hide', !text)
      if (text) tip.textContent = text
      skipBtn.classList.toggle('hide', !text)
      root.classList.toggle('tut-off', !text)
    },
    setTutorialActive(on) {
      skipBtn.classList.toggle('hide', !on)
      root.classList.toggle('tut-off', !on)
    },
    setCatchOfHour(secondsLeft, best, playerName) {
      const m = Math.floor(secondsLeft / 60)
      const s = Math.floor(secondsLeft % 60)
      coh.querySelector('.coh-time').textContent = `${m}:${String(s).padStart(2, '0')}`
      const sub = coh.querySelector('.coh-sub')
      const html = best
        ? `<span>#1 ${escapeHtml(playerName)}</span><span style="color:${RARITIES[best.rarity].color}">${escapeHtml(best.name)}</span><span class="odds">1 in ${best.odds.toLocaleString()}</span>`
        : '<span>NO CATCHES YET THIS HOUR</span>'
      if (sub.dataset.html !== html) {
        sub.innerHTML = html
        sub.dataset.html = html
      }
    },
    setWeather(name, secondsLeft, buff) {
      const m = Math.floor(secondsLeft / 60)
      const s = Math.floor(secondsLeft % 60)
      weather.querySelector('.weather-name').textContent = name
      weather.querySelector('.weather-time').textContent = `${name === 'Snowstorm' ? 'Ends' : 'Next storm'} in ${m}:${String(s).padStart(2, '0')}`
      const b = weather.querySelector('.weather-buff')
      b.textContent = buff || ''
      b.classList.toggle('hide', !buff)
    },
    // v 0..1 on the meter, mult the luck it gives.
    setCharge(v, mult) {
      chargeFill.style.height = `${v * 100}%`
      const hue = 52 + v * 50
      chargeFill.style.setProperty('--fill', `linear-gradient(180deg, hsl(${hue} 85% 62%), hsl(${hue} 75% 48%))`)
      chargeVal.textContent = `${mult.toFixed(2)}x`
      chargeVal.style.color = `hsl(${hue} 90% ${78 - v * 8}%)`
    },
    setDepth(d, max) {
      depthFill.style.height = `${Math.min(1, d / max) * 100}%`
      depthM.textContent = `${Math.floor(d)}m`
      depthMax.textContent = `Max ${max}m`
    },
    setDiveLuck(v, kick) {
      diveLuck.textContent = `${v.toFixed(2)}x`
      diveLuck.style.color = v >= 1.9 ? '#ffd23a' : v >= 1.3 ? '#8ff06a' : v >= 1 ? '#ffffff' : '#ff7a8a'
      if (kick) {
        diveLuck.classList.remove('kick')
        void diveLuck.offsetWidth
        diveLuck.classList.add('kick')
      }
    },
    popGate(value) {
      const good = value > 0
      const e = h('div', `pop o ${good ? 'good' : 'bad'}`, `${good ? '+' : '-'}${Math.abs(value).toFixed(2)}`)
      popSide = (popSide + 1) % 3
      e.style.left = `${[50, 26, 74][popSide] + (Math.random() - 0.5) * 10}%`
      pops.append(e)
      setTimeout(() => e.remove(), 1200)
    },
    setVs(kg, magnetKg) {
      vsKg.textContent = `${formatKg(kg)} KG`
      setG(vsMag, `${magnetKg} KG`)
    },
    setStatus(text, grad, hooked = false) {
      vsStatus.className = `vs-status${hooked ? ' hooked' : ''}`
      vsStatus.innerHTML = `<span class="g ${grad}" data-t="${text}">${text}</span>`
    },
    setStatusColor(text, color) {
      vsStatus.className = 'vs-status'
      vsStatus.innerHTML = `<span class="g" style="--grad:linear-gradient(180deg,#fff 0%,${color} 55%,${color} 100%)" data-t="${text}">${text}</span>`
    },
    setReel(p, danger) {
      knob.style.left = `${p * 100}%`
      knob.classList.toggle('danger', danger)
      root.classList.toggle('danger', danger)
    },
    reelTapFx() {
      knob.classList.remove('tap')
      void knob.offsetWidth
      knob.classList.add('tap')
    },
    showCard(c, isNew, discovered) {
      const r = RARITIES[c.rarity]
      cardWrap.innerHTML = ''
      const card = h(
        'div',
        'card',
        `<div class="card-head"><div class="ic">${ICONS.star}</div>${ot(isNew ? 'NEW DISCOVERY!' : 'NICE CATCH!')}<div class="ic">${ICONS.star}</div></div>
         <div class="card-name o">${escapeHtml(c.name)}</div>
         <div class="card-pill o">${r.label}</div>
         <div class="card-stats o"><span>1 in ${c.odds.toLocaleString()}</span><span class="dot">●</span><span class="kg">${formatKg(c.kg)} KG</span><span class="dot">●</span><span class="usd">${formatMoney(c.value)}</span></div>`,
      )
      card.style.setProperty('--rc', r.color)
      card.style.setProperty('--rd', r.dark)
      cardWrap.append(card)
      if (isNew) cardWrap.append(h('div', 'card-foot o', `New in your Index • ${discovered} / ${INDEX_TOTAL} discovered`))
      setTimeout(() => card.querySelector('.card-pill')?.classList.add('on'), 380)
    },
    banner(text, grad) {
      const e = h('div', 'banner', gt(text, grad))
      root.append(e)
      setTimeout(() => e.remove(), 1700)
    },
    toast(text) {
      root.querySelectorAll('.toast').forEach((t) => t.remove())
      const e = h('div', 'toast o', escapeHtml(text))
      root.append(e)
      setTimeout(() => e.remove(), 2300)
    },
    // A quick white-out to hide a camera cut; fn runs at full white.
    flash(fn, color = '#d8f2ff') {
      flash.style.background = color
      flash.classList.add('on')
      setTimeout(() => {
        fn?.()
        flash.classList.remove('on')
      }, 130)
    },
    closePanel,
    get panelOpen() {
      return !!panel
    },
    isTouch: touchUI,
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
}

// --- Item thumbnails: rendered once per item into a data URL (a tiny offscreen renderer). ---
const thumbs = new Map()
let thumbKit = null
export function thumbnail(id, mutation) {
  const key = `${id}|${mutation}`
  if (thumbs.has(key)) return thumbs.get(key)
  if (!thumbKit) {
    try {
      const renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
      renderer.setSize(128, 128)
      renderer.outputColorSpace = SRGBColorSpace
      const scene = new Scene()
      scene.add(new AmbientLight('#ffffff', 1.4))
      const sun = new DirectionalLight('#ffffff', 2.2)
      sun.position.set(2, 4, 3)
      scene.add(sun)
      const camera = new PerspectiveCamera(30, 1, 0.1, 50)
      thumbKit = { renderer, scene, camera }
    } catch {
      thumbKit = false
    }
  }
  if (!thumbKit) return ''
  const { renderer, scene, camera } = thumbKit
  const model = buildItemModel(id, mutation, 1.6)
  model.rotation.y = -0.5
  scene.add(model)
  const box = new Box3().setFromObject(model)
  const c = box.getCenter(new Vector3())
  const r = box.getSize(new Vector3()).length() * 0.5
  camera.position.set(c.x + r * 0.9, c.y + r * 0.9, c.z + r * 3.2)
  camera.lookAt(c)
  renderer.render(scene, camera)
  const url = renderer.domElement.toDataURL()
  scene.remove(model)
  thumbs.set(key, url)
  return url
}
