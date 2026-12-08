// Rewards and the small bits of state behind the HUD windows (src/ui/): the Daily Login calendar,
// Playtime Gifts, Daily Bounties, the potion stash drunk from the Bag, money-bought pet / crew slots
// and Welcome Back's "Claim x10". State lives in save.prog() (fishing/save.js, synced to the
// backend); every change goes through progression.markChanged (save + notify).
import { MERCHANT, REBIRTH, REWARDS } from '../config.js'
import * as save from '../fishing/save.js'
import { ITEM_BY_ID, RARITIES } from '../fishing/items.js'
import { MUTATIONS_INFO } from '../config.js'
import * as prog from '../progression.js'
import { serverNow } from '../market.js'
import { onSale } from '../shop/sellShop.js'
import { onServer, sendServer } from '../net.js'

const P = () => save.prog()
const DAY_MS = 86400000
export const utcDay = (ms = serverNow()) => Math.floor(ms / DAY_MS)
export const nextDayIn = () => ((utcDay() + 1) * DAY_MS - serverNow()) / 1000 // s until the next UTC day

const listeners = new Set()
export function onRewards(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
function emit(reason) {
  for (const fn of listeners) {
    try {
      fn(reason)
    } catch (err) {
      console.warn('[rewards] listener threw', err)
    }
  }
}
function changed(reason) {
  prog.markChanged(reason)
  emit(reason)
}

// --- Granting rewards --------------------------------------------------------------------------
// Money rewards grow with rebirths (each rebirth costs REBIRTH.growth x more).
export const moneyScale = () => REBIRTH.growth ** save.getRebirths()
export const scaledMoney = (n) => Math.round(n * moneyScale())
export const potionDef = (id) => MERCHANT.potions.find((p) => p.id === id) || null

// A treasure as a reward: the catch the fishing loop would make, mid-weight.
export function makeCatch(id, mutation = '') {
  const item = ITEM_BY_ID[id]
  if (!item) return null
  const m = Object.hasOwn(MUTATIONS_INFO, mutation) ? mutation : ''
  const kg = Math.round(((item.kg[0] + item.kg[1]) / 2) * 100) / 100
  const value = Math.max(1, Math.round(item.value * 1.1 * (m ? MUTATIONS_INFO[m].value : 1)))
  return { id: item.id, name: (m ? `${MUTATIONS_INFO[m].label} ` : '') + item.name, rarity: item.rarity, odds: item.odds, kg, value, mutation: m }
}

let granting = false // treasure we add is not a "catch" for the bounties
// Gives a reward entry; returns what it gave (for the toast / pop).
export function grant(r) {
  const got = []
  if (r.money) {
    const n = scaledMoney(r.money)
    save.addMoney(n)
    got.push({ type: 'money', n })
  }
  if (r.item) {
    const c = makeCatch(r.item, r.mutation)
    if (c) {
      granting = true
      save.addToBag(c)
      save.discover(c.id, c.mutation)
      granting = false
      got.push({ type: 'item', c })
    }
  }
  if (r.potion && potionDef(r.potion)) {
    addPotion(r.potion, r.n || 1)
    got.push({ type: 'potion', p: potionDef(r.potion), n: r.n || 1 })
  }
  changed('grant')
  return got
}

// --- Potion stash (Bag > Consumables) ----------------------------------------------------------
export const potionBag = () => Object.entries(P().potionBag).filter(([id, n]) => n > 0 && potionDef(id))
export function addPotion(id, n = 1) {
  P().potionBag[id] = (P().potionBag[id] || 0) + n
}
// Drinks one: its minutes go on the running boost of the same effect (capped like the Merchant's).
export function drinkPotion(id) {
  const p = potionDef(id)
  if (!p || !(P().potionBag[id] > 0)) return 'none'
  const left = P().potions[p.effect] || 0
  if (left >= MERCHANT.maxSeconds) return 'max'
  P().potionBag[id] -= 1
  if (P().potionBag[id] <= 0) delete P().potionBag[id]
  P().potions[p.effect] = Math.min(MERCHANT.maxSeconds, left + p.minutes * 60)
  changed('potion')
  return null
}

// --- Daily Login --------------------------------------------------------------------------------
// Signed in: the backend's calendar (daily.ts: `daily` view, `claimDaily` -> `dailyResult`).
// Guests and offline (`daily` { local: true } or no server):
// the same rules on prog.dailyLocal with the server-synced clock.
const DAYS = REWARDS.daily.length
let serverDaily = null // { unlocked, claimed, nextAt } once the server sent one
let pendingClaim = -1

function rollLocal() {
  const s = P().dailyLocal
  const today = utcDay()
  if (s.last >= today) return false
  if (s.day === 0 || s.claimed.length >= DAYS) {
    s.day = 1
    s.claimed = []
  } else s.day = Math.min(DAYS, s.day + 1)
  s.last = today
  return true
}
// { unlocked: days open this cycle, claimed: [i], nextIn: s until the next day opens }
export function daily() {
  if (serverDaily) return { unlocked: serverDaily.unlocked, claimed: serverDaily.claimed, nextIn: Math.max(0, (serverDaily.nextAt - serverNow()) / 1000) }
  if (rollLocal()) changed('daily')
  const s = P().dailyLocal
  return { unlocked: s.day, claimed: s.claimed, nextIn: nextDayIn() }
}
export const dailyClaimable = () => {
  const d = daily()
  for (let i = 0; i < d.unlocked; i++) if (!d.claimed.includes(i)) return i
  return -1
}
// Claims the first open day; the reward lands when the server (or the local calendar) agrees.
// cb(got | null, reason).
let claimCb = null
export function claimDaily(cb) {
  const i = dailyClaimable()
  if (i < 0) return cb?.(null, 'locked')
  if (serverDaily) {
    if (pendingClaim >= 0) return
    pendingClaim = i
    claimCb = cb
    if (!sendServer('claimDaily', { day: i })) {
      pendingClaim = -1
      claimCb = null
      cb?.(null, 'offline')
    }
    return
  }
  P().dailyLocal.claimed.push(i)
  cb?.(grant(REWARDS.daily[i]), null)
}
onServer('daily', (v) => {
  if (v?.local) {
    serverDaily = null
    return emit('daily')
  }
  if (!v || !Array.isArray(v.claimed)) return
  serverDaily = { unlocked: v.unlocked, claimed: v.claimed, nextAt: v.nextAt }
  emit('daily')
})
onServer('dailyResult', (v) => {
  if (!v) return
  if (Array.isArray(v.claimed)) serverDaily = { unlocked: v.unlocked, claimed: v.claimed, nextAt: v.nextAt }
  const cb = claimCb
  const i = pendingClaim
  pendingClaim = -1
  claimCb = null
  if (v.ok && v.day === i) cb?.(grant(REWARDS.daily[i]), null)
  else cb?.(null, v.reason || 'locked')
  emit('daily')
})
let askedRefresh = 0
function refreshDaily() {
  if (!serverDaily || serverNow() < serverDaily.nextAt || Date.now() - askedRefresh < 30000) return
  askedRefresh = Date.now()
  sendServer('dailyRefresh', {})
}

// --- Playtime Gifts + Daily Bounties (reset each UTC day) ----------------------------------------
function rollDay() {
  const today = utcDay()
  let reset = false
  if (P().giftDay !== today) {
    P().giftDay = today
    P().giftTime = 0
    P().giftsClaimed = []
    reset = true
  }
  if (P().bountyDay !== today) {
    P().bountyDay = today
    P().bountyProgress = {}
    P().bountyClaimed = []
    reset = true
  }
  return reset
}
export const playSeconds = () => P().giftTime
// 'claimed' | 'ready' | seconds left
export function giftState(i) {
  if (P().giftsClaimed.includes(i)) return 'claimed'
  const left = REWARDS.gifts[i].at - P().giftTime
  return left <= 0 ? 'ready' : left
}
export const giftsReady = () => REWARDS.gifts.reduce((n, _, i) => n + (giftState(i) === 'ready'), 0)
export function claimGift(i) {
  if (giftState(i) !== 'ready') return null
  P().giftsClaimed.push(i)
  return grant(REWARDS.gifts[i])
}

const bountyGoal = (b) => (b.kind === 'sell' ? scaledMoney(b.goal) : b.goal)
export function bounty(b) {
  const goal = bountyGoal(b)
  const have = Math.min(goal, P().bountyProgress[b.id] || 0)
  return { goal, have, done: have >= goal, claimed: P().bountyClaimed.includes(b.id) }
}
export const bountiesReady = () => REWARDS.bounties.filter((b) => {
  const s = bounty(b)
  return s.done && !s.claimed
}).length
export function claimBounty(id) {
  const b = REWARDS.bounties.find((x) => x.id === id)
  if (!b) return null
  const s = bounty(b)
  if (!s.done || s.claimed) return null
  P().bountyClaimed.push(id)
  return grant(b.reward)
}
function addProgress(kind, n, c) {
  rollDay()
  let any = false
  for (const b of REWARDS.bounties) {
    if (b.kind !== kind && !(kind === 'catch' && b.kind === 'rare')) continue
    if (b.kind === 'rare' && (!c || RARITIES[c.rarity].tier < RARITIES[b.rarity].tier)) continue
    P().bountyProgress[b.id] = (P().bountyProgress[b.id] || 0) + (b.kind === 'rare' ? 1 : n)
    any = true
  }
  if (any) changed('bounty')
}
// A catch = the bag grew by one that we didn't grant. Sales come from the Sell window and the Bag.
let bagLen = save.getBag().length
save.onBag((reason) => {
  const bag = save.getBag()
  if (bag.length > bagLen && !granting && reason !== 'load') for (const c of bag.slice(bagLen)) addProgress('catch', 1, c)
  bagLen = bag.length
})
export const recordSale = (total) => total > 0 && addProgress('sell', total)
// Deferred: sellShop.js -> hud.js -> src/ui -> here is an import cycle, so onSale may not exist yet.
setTimeout(() => onSale((total) => recordSale(Number(total) || 0)))

// --- Extra pet / crew slots (money only) ---------------------------------------------------------
const slotKey = (kind) => (kind === 'pet' ? 'petSlotsBought' : 'crewSlotsBought')
export const slotsBought = (kind) => P()[slotKey(kind)] || 0
export const nextSlotPrice = (kind) => {
  const p = REWARDS.slots[kind][slotsBought(kind)]
  return p == null ? null : p
}
export function buySlot(kind) {
  const price = nextSlotPrice(kind)
  if (price == null) return 'max'
  if (!save.spendMoney(price)) return 'money'
  P()[slotKey(kind)] = slotsBought(kind) + 1
  changed('slots')
  return null
}

// --- Welcome Back: "Claim x10" pays REWARDS.offlineTimes - 1 more for offlinePrice x the earnings -----
export const offlineBoostPrice = (earned) => Math.round(earned * REWARDS.offlinePrice)
export function boostOffline(earned) {
  if (!save.spendMoney(offlineBoostPrice(earned))) return 0
  const extra = earned * (REWARDS.offlineTimes - 1)
  save.addMoney(extra)
  changed('offline')
  return extra
}

// --- Clock: playtime counts only while the tab is visible ----------------------------------------
let last = performance.now()
let saveIn = 0
setInterval(() => {
  const now = performance.now()
  const dt = Math.min(5, (now - last) / 1000)
  last = now
  if (document.visibilityState !== 'visible') return
  const reset = rollDay()
  const before = giftsReady()
  P().giftTime += dt
  refreshDaily()
  saveIn -= dt
  if (reset || giftsReady() !== before) changed('gifts')
  else if (saveIn <= 0) {
    saveIn = 15
    save.saveProg()
  }
  emit('tick')
}, 1000)
rollDay()
