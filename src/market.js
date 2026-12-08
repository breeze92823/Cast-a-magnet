import { SELL } from './config.js'

// The treasure market: one multiplier on every sale, changing every
// SELL.market.period seconds. The game server decides it (`market` message, so
// every player sees the same price); offline the same formula runs on the local
// clock. Keep multFor in step with the backend's src/market.ts.

const M = SELL.market
const periodMs = M.period * 1000

export function multFor(window) {
  let h = Math.imul(window ^ 0x5f3759df, 0x9e3779b1)
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  return Math.round((M.min + ((h >>> 0) / 4294967296) * (M.max - M.min)) * 100) / 100
}

let offset = 0 // server clock - local clock, ms
let served = null // { mult, nextAt } from the server

export function applyMarket(msg) {
  if (!msg || !Number.isFinite(msg.mult) || !Number.isFinite(msg.nextAt) || !Number.isFinite(msg.serverTime)) return
  offset = msg.serverTime - Date.now()
  served = { mult: Math.min(M.max, Math.max(M.min, msg.mult)), nextAt: msg.nextAt }
}

// The server's clock (the local one offline): the Merchant restocks on it.
export const serverNow = () => Date.now() + offset

// { mult, left: seconds until it changes }
export function marketNow() {
  const now = Date.now() + offset
  const w = Math.floor(now / periodMs)
  const nextAt = (w + 1) * periodMs
  const mult = served && served.nextAt === nextAt ? served.mult : multFor(w)
  return { mult, left: (nextAt - now) / 1000 }
}

// What a sale of treasure worth `value` pays at `mult`.
export const payout = (value, mult) => (value > 0 ? Math.max(1, Math.round(value * mult)) : 0)
