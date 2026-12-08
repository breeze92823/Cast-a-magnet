// Rewarded ads (Boxity plays them). The reward is given only after the game server has checked
// the single-use token with Boxity, so the button needs both ads and a server connection.
import { adsAvailable, showRewardedAd } from './bloxity.js'
import { net, onServer, sendServer } from './net.js'

let nextId = 1
const waiting = new Map() // request id -> resolve
let listening = false
function listen() {
  if (listening) return
  listening = true
  onServer('adRewardResult', (m) => {
    waiting.get(m?.id)?.(m.ok ? 'ok' : 'refused')
    waiting.delete(m?.id)
  })
}

export const canWatchForReward = () => net.connected && adsAvailable()

// 'ok' = pay the reward; anything else means no ad was watched (or it could not be confirmed).
export async function watchForReward(placement) {
  listen()
  const r = await showRewardedAd(placement)
  if (r.status !== 'completed' || !r.rewardToken) return r.status
  const id = nextId++
  return new Promise((resolve) => {
    waiting.set(id, resolve)
    if (!sendServer('adReward', { token: r.rewardToken, id })) resolve('offline')
    setTimeout(() => resolve('timeout'), 12000)
  })
}
