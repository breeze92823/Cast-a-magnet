// Boxity events (docs: Events and knobs). The game server declares the knobs (backend
// src/platform.ts KNOBS) and sends their live values; Boxity draws all the event UI itself.
const RANGE = { coins: [1, 3], luck: [1, 3], moveSpeed: [1, 1.5], jumpPower: [1, 1.4] }

export const knobs = { coins: 1, luck: 1, moveSpeed: 1, jumpPower: 1, timeOfDay: 'day' }
const listeners = new Set()
export function onKnobs(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function applyKnobs(values) {
  if (!values || typeof values !== 'object') return
  for (const [key, [min, max]] of Object.entries(RANGE)) {
    const v = Number(values[key] ?? 1)
    knobs[key] = Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : 1
  }
  knobs.timeOfDay = values.timeOfDay === 'night' ? 'night' : 'day'
  for (const fn of listeners) fn(knobs)
}
