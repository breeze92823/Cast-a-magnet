// Which of the plaza's docks is the local player's. The server hands out one per player in a
// room (backend WorldRoom.freeDock); offline it stays dock 0. Spawn, BASE, the crew, the floor
// upgrades and the tutorial arrow all follow it.
import { DOCKS, SPAWN } from './config.js'

export const home = { dock: 0 }

// Yaw of dock i's local +Z (out to sea); dock 0 points to -Z (docks.js).
export const dockYaw = (i) => Math.PI + (i * Math.PI * 2) / DOCKS.count

// A point in dock i's own frame -> world (x, z).
export function dockToWorld(i, x, z) {
  const c = Math.cos(dockYaw(i))
  const s = Math.sin(dockYaw(i))
  return { x: x * c + z * s, z: -x * s + z * c }
}

// SPAWN is dock 0's; every dock has the same one in its own frame.
export const spawnOf = (i) => ({ ...dockToWorld(i, 0, -SPAWN.z), y: SPAWN.y })

const listeners = new Set()
// fn(dock, previous) when the server moves us to another dock.
export function onHome(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
export function setHome(i) {
  if (!Number.isInteger(i) || i < 0 || i >= DOCKS.count || i === home.dock) return
  const previous = home.dock
  home.dock = i
  for (const fn of listeners) fn(i, previous)
}
