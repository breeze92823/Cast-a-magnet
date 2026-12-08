// Everything the plaza's shops change besides magnets and the bag: stall upgrades, rebirths and
// the Rebirth Shop's perks, pets and crew (open eggs / chests, equip, sell, fuse), the Merchant's
// potions, and the money the crew earns. State lives in fishing/save.js (prog); every change
// notifies onProg (economy.js passes it on to the backend save).
import {
  CHESTS, CREW_BY_ID, DOCKS, EGGS, MERCHANT, MUTATIONS_INFO, PERKS, PET_BY_ID, PHYSICS, REBIRTH, SIZES, SUMMON, UPGRADES, VARIANTS,
} from './config.js'
import { ITEM_BY_ID } from './fishing/items.js'
import { knobs } from './knobs.js'
import * as save from './fishing/save.js'
import { serverNow } from './market.js'

const listeners = new Set()
export function onProg(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
// For modules that edit prog() themselves (src/ui/rewards.js): notifies (net.js then saves).
export const markChanged = (reason) => changed(reason)
function changed(reason) {
  for (const fn of listeners) {
    try {
      fn(reason)
    } catch (err) {
      console.warn('[progression] listener threw', err)
    }
  }
}
const P = () => save.prog()
const int = (v, max) => Math.max(0, Math.min(max, Math.floor(v) || 0))

// --- Upgrades stall -------------------------------------------------------------------
export const upgradeLevel = (id) => int(P().upgrades[id], UPGRADES[id].values.length - 1)
export const upgradeValue = (id, level = upgradeLevel(id)) => UPGRADES[id].values[level]
export const upgradeMaxed = (id) => upgradeLevel(id) >= UPGRADES[id].values.length - 1
export const upgradePrice = (id) => Math.round(UPGRADES[id].price * UPGRADES[id].growth ** upgradeLevel(id))
export function buyUpgrade(id) {
  if (upgradeMaxed(id) || !save.spendMoney(upgradePrice(id))) return false
  P().upgrades[id] = upgradeLevel(id) + 1
  changed('upgrade')
  return true
}

// --- Dock floors (bought at the dock's upgrade board, $ only; rebirth keeps them) -----------
const FLOORS = DOCKS.floors.upgrades
export const dockFloors = () => Math.max(1, int(P().floors, FLOORS.length + 1))
export const floorSlots = () => DOCKS.stands.perSide * 2 // stands per floor
export const displaySlots = () => dockFloors() * floorSlots()
// The next floor to buy: { floor, price, rebirth } or null when the dock is fully built.
export function nextFloor() {
  const f = dockFloors()
  const u = FLOORS[f - 1]
  return u ? { floor: f + 1, price: u.price, rebirth: u.rebirth } : null
}
// Why the next floor can't be bought: 'maxed' | 'rebirth' | 'money' | null (it can).
export function floorBlocker() {
  const n = nextFloor()
  if (!n) return 'maxed'
  if (save.getRebirths() < n.rebirth) return 'rebirth'
  if (save.getMoney() < n.price) return 'money'
  return null
}
export function buyFloor() {
  const why = floorBlocker()
  if (why) return why
  const n = nextFloor()
  if (!save.spendMoney(n.price)) return 'money'
  P().floors = n.floor
  changed('floor')
  return null
}

// --- Display stands: treasure moved from the bag onto a stand earns money (rebirth keeps it) ----
// prog.displays = [{ s: stand index (floor by floor, 8 a floor), id, kg, value, mutation, fav }]
export const displays = () => P().displays.filter((d) => d && d.s >= 0 && d.s < displaySlots() && Object.hasOwn(ITEM_BY_ID, d.id))
export const displayAt = (s) => displays().find((d) => d.s === s) || null
export const displayPay = (c) => Math.max(DOCKS.display.minPay, c.value / DOCKS.display.payback)
export const displayIncome = () => displays().reduce((sum, d) => sum + displayPay(d), 0) * payoutMult()
// Moves bag catch `uid` onto empty stand `s`; false when that can't be done.
export function placeDisplay(s, uid) {
  const c = save.getBag().find((x) => x.uid === uid)
  if (!c || !Number.isInteger(s) || s < 0 || s >= displaySlots() || displayAt(s)) return false
  P().displays = [...P().displays.filter((d) => d.s !== s), { s, id: c.id, kg: c.kg, value: c.value, mutation: c.mutation || '', fav: !!c.fav }]
  save.removeFromBag(uid)
  changed('display')
  return true
}
// Puts stand `s`'s treasure back in the bag. Returns null, 'empty' or 'full' (the bag).
export function takeDisplay(s) {
  const d = displayAt(s)
  if (!d) return 'empty'
  if (save.bagFull()) return 'full'
  const item = ITEM_BY_ID[d.id]
  const mutation = MUTATIONS_INFO[d.mutation] ? d.mutation : ''
  P().displays = P().displays.filter((x) => x !== d)
  save.addToBag({ id: d.id, name: (mutation ? `${MUTATIONS_INFO[mutation].label} ` : '') + item.name, rarity: item.rarity, odds: item.odds, kg: d.kg, value: d.value, mutation, fav: !!d.fav })
  changed('display')
  return null
}

// --- Rebirth + perks ------------------------------------------------------------------------
export const perkLevel = (id) => int(P().perks[id], PERKS[id].max)
export const perkValue = (id, level = perkLevel(id)) => level * PERKS[id].step
export const tokens = () => int(P().tokens, 1e9)
export function buyPerk(id) {
  const k = PERKS[id]
  if (perkLevel(id) >= k.max || tokens() < k.cost) return false
  P().tokens = tokens() - k.cost
  P().perks[id] = perkLevel(id) + 1
  if (id === 'auto') P().autoRebirth = true
  changed('perk')
  return true
}
export const rebirthCost = (n = save.getRebirths()) => {
  const c = REBIRTH.costs
  return n < c.length ? c[n] : Math.round(c[c.length - 1] * REBIRTH.after ** (n - c.length + 1))
}
export const canRebirth = () => save.getRebirths() < REBIRTH.max && save.getMoney() >= rebirthCost()
export function doRebirth() {
  if (!canRebirth()) return false
  save.setRebirths(save.getRebirths() + 1)
  P().tokens = tokens() + REBIRTH.tokens
  save.setMoney(0)
  changed('rebirth')
  return true
}
export const autoRebirthOn = () => perkLevel('auto') > 0 && !!P().autoRebirth
export function setAutoRebirth(on) {
  P().autoRebirth = !!on
  changed('perk')
}

// Multipliers the rest of the game reads.
export const walkMult = () => (1 + perkValue('walk')) * knobs.moveSpeed
export const walkSpeed = (level = perkLevel('walk')) => PHYSICS.walkSpeed * (1 + perkValue('walk', level))
export const fishMult = () => 1 + perkValue('fish')
export const mutationMult = () => 1 + perkValue('mutation')
export const payoutMult = () => (1 + perkValue('payout')) * knobs.coins
export const reelPower = () => upgradeValue('reel')
export const ropeDepth = () => upgradeValue('rope')

// --- Pets and crew -----------------------------------------------------------------------
const KINDS = {
  pet: { list: 'pets', seen: 'eggsSeen', byId: PET_BY_ID, source: EGGS, slots: SUMMON.petSlots, sell: 'egg' },
  crew: { list: 'crew', seen: 'crewSeen', byId: CREW_BY_ID, source: CHESTS, slots: SUMMON.crewSlots, sell: 'chest' },
}
export const kindInfo = (kind) => KINDS[kind]
// Slots = the base (SUMMON) + the ones bought with money (src/ui/rewards.js).
export const slotsOf = (kind) => KINDS[kind].slots + int(P()[kind === 'pet' ? 'petSlotsBought' : 'crewSlotsBought'], 99)
export const owned = (kind) => P()[KINDS[kind].list].filter((u) => Object.hasOwn(KINDS[kind].byId, u.kind))
export const unitDef = (kind, u) => KINDS[kind].byId[u.kind]
export const variantOf = (u) => u.tier % VARIANTS.length
export const sizeOf = (u) => Math.min(SIZES.length - 1, Math.floor(u.tier / VARIANTS.length))
export const tierOf = (size, variant) => size * VARIANTS.length + variant
export const strength = (u) => VARIANTS[variantOf(u)].mult * SIZES[sizeOf(u)].mult
export const unitName = (kind, u) => [VARIANTS[variantOf(u)].label, SIZES[sizeOf(u)].label, unitDef(kind, u).name].filter(Boolean).join(' ')
// A pet's +luck, or a crew member's $/s.
export const unitPower = (kind, u) => (kind === 'pet' ? unitDef(kind, u).luck : unitDef(kind, u).pay) * strength(u)
export const sellValue = (kind, u) => {
  const d = unitDef(kind, u)
  return Math.round(KINDS[kind].source[d.source].price * SUMMON.sellBack[d.r] * VARIANTS[variantOf(u)].mult * SUMMON.fuseCount ** sizeOf(u))
}
export const seen = (kind, id) => P()[KINDS[kind].seen].includes(id)
export const equippedUnits = (kind) => owned(kind).filter((u) => u.equipped).slice(0, slotsOf(kind))

// Equipped pets' luck multiplier: their raw +luck, softened so it never passes 1 + SUMMON.petLuckCap.
export const petLuck = () => {
  const raw = equippedUnits('pet').reduce((s, u) => s + unitPower('pet', u), 0)
  return 1 + SUMMON.petLuckCap * (1 - Math.exp(-raw / SUMMON.petLuckCap))
}
export const crewIncome = () => equippedUnits('crew').reduce((s, u) => s + unitPower('crew', u), 0) * payoutMult()

export const dockIncome = () => crewIncome() + displayIncome()

export function toggleEquip(kind, u) {
  if (!u.equipped && equippedUnits(kind).length >= slotsOf(kind)) return false
  u.equipped = !u.equipped
  changed(kind)
  return true
}
export function toggleLock(kind, u) {
  u.locked = !u.locked
  changed(kind)
}
function equipTop(kind) {
  const all = owned(kind)
  all.sort((a, b) => unitPower(kind, b) - unitPower(kind, a))
  all.forEach((u, i) => (u.equipped = i < slotsOf(kind)))
}
export function equipBest(kind) {
  equipTop(kind)
  changed(kind)
}
export function sellUnit(kind, u) {
  const list = P()[KINDS[kind].list]
  const i = list.indexOf(u)
  if (i < 0 || u.locked) return 0
  const value = sellValue(kind, u)
  list.splice(i, 1)
  save.addMoney(value)
  changed(kind)
  return value
}

// --- Opening eggs (kind 'pet') and chests (kind 'crew') -------------------------------------
function rollOne(source) {
  let r = Math.random() * source.odds.reduce((a, b) => a + b, 0)
  let i = 0
  while (i < source.odds.length - 1 && r >= source.odds[i]) r -= source.odds[i++]
  const v = Math.random()
  const variant = v < VARIANTS[2].chance ? 2 : v < VARIANTS[2].chance + VARIANTS[1].chance ? 1 : 0
  return { def: source.units[i], variant }
}
export const autoSellLevel = (kind) => int(P().autoSell[KINDS[kind].sell], SUMMON.autoSell.length - 1)
export function cycleAutoSell(kind) {
  P().autoSell[KINDS[kind].sell] = (autoSellLevel(kind) + 1) % SUMMON.autoSell.length
  changed('autoSell')
}
export const openPrice = (kind, index, count) => Math.round(KINDS[kind].source[index].price * (count > 1 ? SUMMON.triple : 1))

// Buys and opens 1 or SUMMON.triple eggs / chests. { error: 'money' | 'full' } or
// { results: [{ def, unit, variant, isNew, sold }] } (sold = $ auto-sell paid, else 0).
export function open(kind, index, count = 1) {
  const K = KINDS[kind]
  const source = K.source[index]
  const n = count > 1 ? 3 : 1
  const price = openPrice(kind, index, n)
  const list = P()[K.list]
  if (list.length + n > SUMMON.storage) return { error: 'full' }
  if (!save.spendMoney(price)) return { error: 'money' }
  const level = autoSellLevel(kind)
  const results = []
  let refund = 0
  for (let i = 0; i < n; i++) {
    const { def, variant } = rollOne(source)
    const unit = { kind: def.id, tier: tierOf(0, variant), equipped: false, locked: false }
    const isNew = !seen(kind, def.id)
    if (isNew) P()[K.seen].push(def.id)
    // Auto-sell takes plain ones only: Shiny and Radiant results are always kept.
    let sold = 0
    if (def.r < level && !variant) {
      sold = sellValue(kind, unit)
      refund += sold
    } else {
      list.push(unit)
      if (equippedUnits(kind).length < slotsOf(kind)) unit.equipped = true
    }
    results.push({ def, unit, variant, isNew, sold })
  }
  if (refund) save.addMoney(refund)
  changed(kind)
  return { results }
}
export const autoUnlocked = () => !!P().autoOpen
export function unlockAuto() {
  if (autoUnlocked()) return true
  if (!save.spendMoney(SUMMON.autoPrice)) return false
  P().autoOpen = true
  changed('autoOpen')
  return true
}

// --- Fuse Machine --------------------------------------------------------------------------
export const fuseKey = (u) => `${u.kind}:${u.tier}`
export const canFuse = (u) => sizeOf(u) < SIZES.length - 1 && !u.locked
// Fuses SUMMON.fuseCount identical units into one of the next size; returns it (or null).
export function fuse(kind, units) {
  const list = P()[KINDS[kind].list]
  const set = [...new Set(units)]
  if (set.length !== SUMMON.fuseCount || !set.every((u) => list.includes(u) && canFuse(u) && fuseKey(u) === fuseKey(set[0]))) return null
  const wasEquipped = set.some((u) => u.equipped)
  const result = { kind: set[0].kind, tier: tierOf(sizeOf(set[0]) + 1, variantOf(set[0])), equipped: false, locked: false }
  for (const u of set) list.splice(list.indexOf(u), 1)
  list.push(result)
  if (wasEquipped && equippedUnits(kind).length < slotsOf(kind)) result.equipped = true
  changed(kind)
  return result
}

// --- Merchant + potions --------------------------------------------------------------------
const periodMs = MERCHANT.period * 1000
const hash = (a, b) => {
  let h = Math.imul(a ^ 0x2545f491, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b)
  h ^= h >>> 15
  h = Math.imul(h, 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
export const stockWindow = () => Math.floor(serverNow() / periodMs)
export const restockIn = () => ((stockWindow() + 1) * periodMs - serverNow()) / 1000
// How many of potion i the window starts with: a pure function of the clock.
function baseStock(window, i) {
  const p = MERCHANT.potions[i]
  if (hash(window, i) >= p.chance) return 0
  const many = p.rarity === 'common' || p.rarity === 'uncommon' ? 3 : 1
  return 1 + Math.floor(hash(window, i + 101) * many)
}
function merchantState() {
  const w = stockWindow()
  if (P().merchant.window !== w) P().merchant = { window: w, bought: {} }
  return P().merchant
}
export function stockOf(id) {
  const i = MERCHANT.potions.findIndex((p) => p.id === id)
  return Math.max(0, baseStock(stockWindow(), i) - (merchantState().bought[id] || 0))
}
export const potionById = (id) => MERCHANT.potions.find((p) => p.id === id)
export function buyPotion(id) {
  const p = potionById(id)
  if (!p || stockOf(id) <= 0) return 'stock'
  if ((P().potions[p.effect] || 0) >= MERCHANT.maxSeconds) return 'max'
  if (!save.spendMoney(p.price)) return 'money'
  const m = merchantState()
  m.bought[id] = (m.bought[id] || 0) + 1
  P().potions[p.effect] = Math.min(MERCHANT.maxSeconds, (P().potions[p.effect] || 0) + p.minutes * 60)
  changed('potion')
  return null
}
export const boosts = () => Object.entries(P().potions).filter(([, s]) => s > 0)
export const potionLuck = () => (P().potions.luck4 > 0 ? 4 : P().potions.luck2 > 0 ? 2 : 1)
export const potionMutation = (mutation) => (P().potions[mutation] > 0 ? MERCHANT.mutationBoost : 1)
// Luck from everything but the magnet and the cast meter.
export const bonusLuck = () => upgradeValue('luck') * petLuck() * potionLuck() * knobs.luck

// --- Clock: potions run out, the dock (crew + displays) pays, auto rebirth --------------------------------
let payClock = 0
let payBank = 0
const payListeners = new Set()
export const onCrewPay = (fn) => payListeners.add(fn)
export function tickProgression(dt, busy) {
  payClock += dt
  if (payClock < 1) return
  const secs = Math.floor(payClock)
  payClock -= secs
  P().lastSeen = Date.now()
  const pot = P().potions
  let ran = false
  for (const k of Object.keys(pot)) {
    pot[k] -= secs
    if (pot[k] <= 0) {
      delete pot[k]
      ran = true
    }
  }
  if (ran) changed('potion')
  payBank += dockIncome() * secs
  const pay = Math.floor(payBank)
  if (pay > 0) {
    payBank -= pay
    save.addMoney(pay)
    for (const fn of payListeners) fn(pay)
  }
  if (!busy && autoRebirthOn() && canRebirth()) doRebirth()
}

// What the dock earned while away: PERKS.offline.share of its income, capped in hours.
export const offlineHours = (level = perkLevel('offline')) => PERKS.offline.base + perkValue('offline', level)
export function collectOffline(lastSeen, now = Date.now()) {
  if (!Number.isFinite(lastSeen) || lastSeen <= 0) return 0
  const away = Math.min(offlineHours() * 3600, (now - lastSeen) / 1000)
  if (away < 60) return 0
  const pay = Math.floor(dockIncome() * away * PERKS.offline.share)
  if (pay > 0) save.addMoney(pay)
  return pay
}
