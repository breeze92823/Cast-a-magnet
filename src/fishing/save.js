import { FISHING, MUTATIONS_INFO, SELL } from '../config.js'
import { ITEM_BY_ID } from './items.js'

// The player's progress: money, the bag of unsold catches, the index of discoveries, the
// equipped magnet, the best catch of the current hour and whether the tutorial is done.
// localStorage carries guests and offline play; for a signed-in account the backend's save
// (net.js) wins, and `owner` keeps one account's local copy out of another's.
// Other modules (the shop) use getMoney/addMoney/spendMoney/onMoney and getMagnet/setMagnet.

const KEY = 'cast-a-magnet:save:v1'
const freshState = () => ({
  owner: '', // account id this copy was last synced with, '' = guest play only
  money: 0,
  bag: [], // catches: { uid, id, name, rarity, odds, kg, value, mutation, fav }
  index: {}, // "id|mutation" -> true
  tutorialDone: false,
  bestHour: null, // { hour, catch }
  magnet: null, // equipped magnet stats, null = the starter
})
const state = freshState()

try {
  Object.assign(state, JSON.parse(localStorage.getItem(KEY) || '{}'))
} catch {
  // A broken save starts fresh.
}
let timer = 0
function persist() {
  clearTimeout(timer)
  timer = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state))
    } catch {
      // Storage full or blocked: play on unsaved.
    }
  }, 150)
}

const moneyListeners = new Set()
const emitMoney = () => moneyListeners.forEach((fn) => fn(state.money))

export const getMoney = () => state.money
export function addMoney(n) {
  state.money = Math.max(0, state.money + n)
  persist()
  emitMoney()
}
export function spendMoney(n) {
  if (state.money < n) return false
  state.money -= n
  persist()
  emitMoney()
  return true
}
export function onMoney(fn) {
  moneyListeners.add(fn)
  fn(state.money)
  return () => moneyListeners.delete(fn)
}

// Backend sync hydrates the wallet after load.
export function setMoney(n) {
  state.money = Math.max(0, n)
  persist()
  emitMoney()
}

// The equipped magnet. setMagnet({ id, name, strength, maxDepth, luck }) also
// writes it into FISHING.magnet, which the dive and reel read at cast time.
export const getMagnet = () => ({ luck: 1, ...FISHING.magnet })
export function setMagnet(m) {
  state.magnet = m
  Object.assign(FISHING.magnet, m)
  persist()
}
if (state.magnet) Object.assign(FISHING.magnet, state.magnet)

// The bag of unsold treasure. uid is local (the Sell window's selection), never saved.
let nextUid = 1
const tag = (c) => Object.assign(c, { uid: nextUid++ })
if (!Array.isArray(state.bag)) state.bag = []
state.bag.forEach(tag)
const bagListeners = new Set()
function bagChanged(reason) {
  persist()
  bagListeners.forEach((fn) => fn(reason))
}
export function onBag(fn) {
  bagListeners.add(fn)
  return () => bagListeners.delete(fn)
}
export const getBag = () => state.bag
export const bagFull = () => state.bag.length >= SELL.bagMax
export function addToBag(c) {
  state.bag.push(tag({ ...c }))
  bagChanged()
}
export function toggleFavorite(uid) {
  const c = state.bag.find((x) => x.uid === uid)
  if (!c) return
  c.fav = !c.fav
  bagChanged()
}
// Removes the sold catches (favorites never go) and pays `total` for them.
export function sellItems(uids, total) {
  const sold = new Set(uids)
  state.bag = state.bag.filter((c) => c.fav || !sold.has(c.uid))
  bagChanged()
  addMoney(total)
}

// What the server stores per catch, and the catch rebuilt from it (unknown items are dropped).
const packCatch = (c) => ({ id: c.id, kg: c.kg, value: c.value, mutation: c.mutation || '', fav: !!c.fav })
function unpackCatch(c) {
  const item = c && Object.hasOwn(ITEM_BY_ID, c.id) ? ITEM_BY_ID[c.id] : null
  if (!item || !Number.isFinite(c.kg) || !Number.isFinite(c.value)) return null
  const mutation = Object.hasOwn(MUTATIONS_INFO, c.mutation) ? c.mutation : ''
  return tag({ id: item.id, name: (mutation ? `${MUTATIONS_INFO[mutation].label} ` : '') + item.name, rarity: item.rarity, odds: item.odds, kg: c.kg, value: c.value, mutation, fav: !!c.fav })
}

// The Index and the tutorial (economy.js passes changes on to the backend save).
const recordListeners = new Set()
export function onRecords(fn) {
  recordListeners.add(fn)
  return () => recordListeners.delete(fn)
}
function recordsChanged() {
  persist()
  recordListeners.forEach((fn) => fn())
}

const indexKey = (id, mutation) => `${id}|${mutation || ''}`
export const isDiscovered = (id, mutation) => !!state.index[indexKey(id, mutation)]
export const discoveredCount = () => Object.keys(state.index).length
// Marks a discovery; true if it was new.
export function discover(id, mutation) {
  const k = indexKey(id, mutation)
  if (state.index[k]) return false
  state.index[k] = true
  recordsChanged()
  return true
}

export const tutorialDone = () => state.tutorialDone
export function finishTutorial() {
  if (state.tutorialDone) return
  state.tutorialDone = true
  recordsChanged()
}

const hourStamp = () => Math.floor(Date.now() / 3600000)
export function bestOfHour() {
  return state.bestHour && state.bestHour.hour === hourStamp() ? state.bestHour.catch : null
}
// Keeps the rarest (highest odds) catch of this clock hour; true if it is the new best.
export function recordHourCatch(c) {
  const best = bestOfHour()
  if (best && best.odds >= c.odds) return false
  state.bestHour = { hour: hourStamp(), catch: c }
  persist()
  return true
}

// --- Magnet shop (src/shop/, src/economy.js) --------------------------------------
// Owned magnet ids (the free starter is implied by economy.js) and rebirths.
state.owned ||= []
state.rebirths ||= 0
export const getOwnedMagnets = () => state.owned
export function addOwnedMagnet(id) {
  if (state.owned.includes(id)) return
  state.owned.push(id)
  persist()
}
export const getRebirths = () => state.rebirths

// --- Pets, crew, upgrades, perks, potions (src/progression.js owns the contents) -------
const freshProg = () => ({
  upgrades: { luck: 0, rope: 0, reel: 0 }, // levels bought (index into UPGRADES.*.values)
  perks: { walk: 0, fish: 0, mutation: 0, payout: 0, offline: 0, auto: 0 },
  tokens: 0,
  autoRebirth: false,
  pets: [], // { kind, tier, equipped, locked }; tier = size * VARIANTS.length + variant
  crew: [],
  eggsSeen: [], // pet / crew ids ever obtained
  crewSeen: [],
  potions: {}, // effect -> seconds left
  merchant: { window: 0, bought: {} },
  autoOpen: false, // the AUTO button is unlocked
  autoSell: { egg: 0, chest: 0 },
  floors: 1, // dock floors built (DOCKS.floors; 1 = just the dock). Kept through rebirth.
  lastSeen: 0,
  // Rewards (src/ui/rewards.js): playtime gifts, daily bounties, stored potions, bought slots.
  giftDay: 0, // UTC day the playtime below belongs to
  giftTime: 0, // s played that day
  giftsClaimed: [], // playtime gift indexes claimed that day
  potionBag: {}, // MERCHANT potion id -> count, drunk from the Bag's Consumables tab
  bountyDay: 0,
  bountyProgress: {}, // bounty id -> progress that day
  bountyClaimed: [],
  petSlotsBought: 0, // extra pet / crew slots bought with money (REWARDS.slots)
  crewSlotsBought: 0,
  dailyLocal: { day: 0, last: -1, claimed: [] }, // Daily Login when the server is unreachable
})
const REPLACE = new Set(['potions', 'potionBag', 'bountyProgress']) // saved objects that replace, not merge
{
  const fresh = freshProg()
  const old = state.prog && typeof state.prog === 'object' ? state.prog : {}
  for (const k of Object.keys(fresh)) {
    const v = old[k]
    if (v === undefined || typeof v !== typeof fresh[k] || Array.isArray(v) !== Array.isArray(fresh[k]) || v === null) continue
    fresh[k] = typeof fresh[k] === 'object' && !Array.isArray(v) && !REPLACE.has(k) ? { ...fresh[k], ...v } : v
  }
  state.prog = fresh
}
export const prog = () => state.prog
export const saveProg = () => persist()
export function setRebirths(n) {
  state.rebirths = Math.max(0, Math.floor(n) || 0)
  persist()
}
// Server sync (src/net.js): what the backend stores, and hydrating from it.
export const serverSnapshot = () => ({ ...structuredClone(state.prog), money: state.money, rebirths: state.rebirths, magnets: [...state.owned], magnet: state.magnet?.id || '', index: Object.keys(state.index), tutorialDone: state.tutorialDone, bag: state.bag.slice(-SELL.bagMax).map(packCatch) })
export function applyServer(doc, magnetStats) {
  // Progression fields the server holds replace the local ones (older saves keep the local value).
  for (const k of Object.keys(state.prog)) {
    const v = doc[k]
    const cur = state.prog[k]
    if (v === undefined || v === null || typeof v !== typeof cur || Array.isArray(v) !== Array.isArray(cur)) continue
    state.prog[k] = typeof cur === 'object' && !Array.isArray(v) && !REPLACE.has(k) ? { ...cur, ...v } : v
  }
  if (Array.isArray(doc.magnets)) state.owned = doc.magnets.filter((id) => typeof id === 'string')
  if (Number.isFinite(doc.rebirths)) setRebirths(doc.rebirths)
  if (typeof doc.magnet === 'string' && magnetStats) setMagnet(magnetStats)
  if (Number.isFinite(doc.money)) setMoney(doc.money)
  if (Array.isArray(doc.bag)) {
    state.bag = doc.bag.map(unpackCatch).filter(Boolean)
    bagChanged('load')
  }
  // Discoveries and the tutorial only ever add up.
  if (Array.isArray(doc.index)) for (const k of doc.index) if (typeof k === 'string') state.index[k] = true
  if (doc.tutorialDone === true) state.tutorialDone = true
  recordsChanged()
}

// Marks the local copy as `userId`'s. True when it held another account's progress, which is
// dropped first (economy.claimSave then refreshes everyone).
export function claimOwner(userId) {
  const other = !!state.owner && state.owner !== userId
  if (other) {
    Object.assign(state, freshState(), { owned: [], rebirths: 0, prog: freshProg() })
  }
  state.owner = userId
  persist()
  return other
}
export function notifyReset() {
  emitMoney()
  bagChanged('load')
  recordsChanged()
}
