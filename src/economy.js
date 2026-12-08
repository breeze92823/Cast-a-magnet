import { FISHING, MAGNETS } from './config.js'
import * as save from './fishing/save.js'
import { collectOffline, markChanged, onProg } from './progression.js'
import { serverNow } from './market.js'

// The shops' view of the player's progress: money and the bag of treasure
// (save.js owns both), rebirths, owned magnets and the equipped one. Equipping writes the
// magnet's stats into FISHING.magnet (save.setMagnet), which the dive and reel
// read at cast time. net.js syncs all of it with the backend.

const FREE = MAGNETS.list[0]
const listeners = new Set()
function emit(reason) {
  for (const fn of listeners) {
    try {
      fn(reason)
    } catch (err) {
      console.warn('[economy] listener threw', err)
    }
  }
}
save.onMoney(() => emit('money'))
save.onBag(() => emit('bag'))
save.onRecords(() => emit('records'))
onProg(() => emit('prog'))

// fn(reason) now and on every change (money, bag, buy, equip, load). Returns an unsubscribe.
export function onEconomy(fn) {
  listeners.add(fn)
  fn('init')
  return () => listeners.delete(fn)
}

export const getMoney = save.getMoney
export const getRebirths = save.getRebirths
export const magnetById = (id) => MAGNETS.byId[id] || null
export const ownsMagnet = (id) => id === FREE.id || save.getOwnedMagnets().includes(id)
export const equippedMagnet = () => magnetById(FISHING.magnet.id) || FREE

const stats = (m) => ({ id: m.id, name: m.name, strength: m.strength, luck: m.luck, maxDepth: m.maxDepth })
if (!magnetById(FISHING.magnet.id)) Object.assign(FISHING.magnet, stats(FREE)) // no magnet chosen yet

// Why a magnet can't be bought right now: 'owned' | 'rebirth' | 'money' | null (it can).
export function magnetBlocker(id) {
  const m = magnetById(id)
  if (!m) return 'missing'
  if (ownsMagnet(id)) return 'owned'
  if (save.getRebirths() < m.rebirth) return 'rebirth'
  if (save.getMoney() < m.price) return 'money'
  return null
}

// Buys and equips a magnet. Returns null on success, else the blocker.
export function buyMagnet(id) {
  const why = magnetBlocker(id)
  if (why) return why
  const m = magnetById(id)
  if (!save.spendMoney(m.price)) return 'money'
  save.addOwnedMagnet(id)
  save.setMagnet(stats(m))
  emit('buy')
  return null
}

export function equipMagnet(id) {
  const m = magnetById(id)
  if (!m || !ownsMagnet(id) || equippedMagnet().id === id) return false
  save.setMagnet(stats(m))
  emit('equip')
  return true
}

// fn($) when the crew's offline earnings are paid on load.
const offlineListeners = new Set()
export const onOffline = (fn) => offlineListeners.add(fn)

// --- Backend save (net.js) ------------------------------------------------------
export const snapshot = () => ({ ...save.serverSnapshot(), magnet: equippedMagnet().id, lastSeen: serverNow() })

// Call before syncing a signed-in account: another account's local progress never carries over.
export function claimSave(userId) {
  if (!save.claimOwner(userId)) return
  save.setMagnet(stats(FREE))
  save.notifyReset()
  markChanged('load')
  emit('load')
}

// Hydrates from the server's saved doc (unknown ids are dropped).
export function applySave(doc) {
  if (!doc || typeof doc !== 'object') return
  const owned = Array.isArray(doc.magnets) ? doc.magnets.filter((id) => magnetById(id) && id !== FREE.id) : undefined
  const eq = typeof doc.magnet === 'string' && magnetById(doc.magnet)
  const ok = eq && (eq.id === FREE.id || (owned ?? save.getOwnedMagnets()).includes(eq.id))
  save.applyServer({ ...doc, magnets: owned }, ok ? stats(eq) : null)
  emit('load')
  const away = collectOffline(doc.lastSeen, doc.serverTime)
  if (away) offlineListeners.forEach((fn) => fn(away))
}
