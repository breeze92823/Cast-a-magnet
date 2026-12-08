// The docks of everyone in the room: our own slot (home.js) and, for each other player, their
// name on the arch, the floors they built, and the treasure and crew on the stands.
import { DOCKS, SUMMON } from './config.js'
import { net } from './net.js'
import { home, setHome } from './home.js'
import { buildCrewStands, disposeCrewStands } from './companions.js'
import { buildDisplays, disposeDisplays, parseStands } from './displays.js'

const parseCrew = (key) =>
  key
    .split(',')
    .filter(Boolean)
    .slice(0, SUMMON.crewSlots)
    .map((entry) => {
      const [kind, tier] = entry.split(':')
      return { kind, tier: Number(tier) || 0 }
    })

export function createNeighbours(scene, docks) {
  // What is drawn on each dock for another player; null = nobody (or ours).
  const shown = Array(DOCKS.count).fill(null) // { name, floors, crewKey, crew, standsKey, items }

  function clear(i) {
    const s = shown[i]
    if (!s) return
    shown[i] = null
    disposeCrewStands(scene, s.crew)
    disposeDisplays(scene, s.items)
    if (i === home.dock) return // ours now: main.js and dockUpgrade.js draw it
    docks.setOwner(i, null)
    docks.setFloors(i, 1)
  }

  function draw(i, p) {
    let s = shown[i]
    if (!s) shown[i] = s = { name: '', floors: 0, crewKey: '', crew: null, standsKey: '', items: null }
    const name = p.username || 'Player'
    if (name !== s.name) docks.setOwner(i, (s.name = name))
    if (p.floors !== s.floors) docks.setFloors(i, (s.floors = p.floors))
    const stands = p.stands || ''
    if (stands !== s.standsKey) {
      s.standsKey = stands
      disposeDisplays(scene, s.items)
      s.items = buildDisplays(scene, i, parseStands(stands))
    }
    const crewKey = `${p.crew}|${stands}|${p.floors}`
    if (crewKey !== s.crewKey) {
      s.crewKey = crewKey
      disposeCrewStands(scene, s.crew)
      s.crew = buildCrewStands(scene, i, parseCrew(p.crew), undefined, new Set(parseStands(stands).map((d) => d.s)), p.floors)
    }
  }

  return {
    update() {
      const players = net.players
      if (!players) {
        for (let i = 0; i < DOCKS.count; i++) clear(i) // offline: nobody else
        return
      }
      const me = players.get(net.sessionId)
      if (!me) return // the roster has not arrived yet
      setHome(me.dock)
      const taken = new Set()
      players.forEach((p, id) => {
        if (id === net.sessionId || p.dock === home.dock) return
        taken.add(p.dock)
        draw(p.dock, p)
      })
      for (let i = 0; i < DOCKS.count; i++) if (!taken.has(i)) clear(i)
    },
  }
}
