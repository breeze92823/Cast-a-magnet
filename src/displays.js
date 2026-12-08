// Treasure shown on a dock's display stands: the model with its name and $/s over it. Also used
// for the other players' docks (neighbours.js). Stand indices count floor by floor, in the same
// order as docks.js builds them (2 a row, nearest the plaza first).
import { Group, Vector3 } from 'three'
import { DOCKS, MUTATIONS_INFO } from './config.js'
import { label } from './propkit.js'
import { ITEM_BY_ID, buildItemModel, formatMoney } from './fishing/items.js'
import { dockToWorld, dockYaw } from './home.js'

const perFloor = () => DOCKS.stands.perSide * 2

// The top of stand s of dock `dock`; yaw faces the sea beside the dock.
export function standSpot(dock, s) {
  const S = DOCKS.stands
  const i = s % perFloor()
  const x = (i % 2 ? 1 : -1) * S.offsetX
  const at = dockToWorld(dock, x, DOCKS.bodyStart + S.first + Math.floor(i / 2) * S.spacing)
  const y = 1.44 + Math.floor(s / perFloor()) * DOCKS.floors.height
  return { position: new Vector3(at.x, y, at.z), yaw: dockYaw(dock) + (x > 0 ? Math.PI / 2 : -Math.PI / 2) }
}

export const freeStands = (taken, floors = 1) =>
  Array.from({ length: perFloor() * Math.max(1, floors) }, (_, s) => s).filter((s) => !taken.has(s))

export const formatPay = (n) => `${n < 10 ? `$${n.toFixed(1)}` : formatMoney(n)}/s`

// The roster's "stand:item:mutation,.." string (net.js) -> entries.
export const parseStands = (key) =>
  (key || '')
    .split(',')
    .filter(Boolean)
    .map((entry) => {
      const [s, id, mutation] = entry.split(':')
      return { s: Number(s), id, mutation: MUTATIONS_INFO[mutation] ? mutation : '' }
    })
    .filter((d) => Number.isInteger(d.s) && d.s >= 0 && d.s < perFloor() * (DOCKS.floors.upgrades.length + 1) && Object.hasOwn(ITEM_BY_ID, d.id))

// entries: [{ s, id, mutation }]; `pay(entry)` adds the $/s line (own dock only).
export function buildDisplays(scene, dock, entries, pay = null) {
  const group = new Group()
  scene.add(group)
  for (const d of entries) {
    const spot = standSpot(dock, d.s)
    const holder = new Group()
    holder.position.copy(spot.position)
    holder.rotation.y = spot.yaw
    holder.add(buildItemModel(d.id, d.mutation, DOCKS.display.height))
    const name = (d.mutation ? `${MUTATIONS_INFO[d.mutation].label} ` : '') + ITEM_BY_ID[d.id].name
    const tag = label(pay ? `${name}\n${formatPay(pay(d))}` : name, pay ? 1.05 : 0.6, { color: '#b8ff8a', outline: '#14321a' })
    tag.position.y = DOCKS.display.height + 1
    holder.add(tag)
    group.add(holder)
  }
  return group
}

export function disposeDisplays(scene, group) {
  if (!group) return
  group.traverse((o) => {
    if (o.isMesh) o.geometry.dispose() // materials are items.js's shared ones
    else if (o.isSprite) {
      o.material.map.dispose()
      o.material.dispose()
    }
  })
  scene.remove(group)
}
