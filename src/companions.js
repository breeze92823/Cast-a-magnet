// The equipped pets (they follow the player) and crew (they stand on the player's dock stands,
// fishing, with what they earn written over their heads). The pet and crew-stand builders also
// draw the other players' (remotePlayers.js, neighbours.js).
import { Group, Vector3 } from 'three'
import { DOCKS, SIZES, SUMMON } from './config.js'
import { label } from './propkit.js'
import { buildCrew, buildPet } from './creatures.js'
import { formatMoney } from './fishing/items.js'
import * as prog from './progression.js'
import { dockToWorld, dockYaw, home, onHome } from './home.js'

// Stand i of dock `dock`, nearest the plaza first.
function crewSpot(dock, i) {
  const S = DOCKS.stands
  const x = (i % 2 ? 1 : -1) * S.offsetX
  const at = dockToWorld(dock, x, DOCKS.bodyStart + S.first + Math.floor(i / 2) * S.spacing)
  // Facing the sea beside the dock.
  return { position: new Vector3(at.x, 1.44, at.z), yaw: dockYaw(dock) + (x > 0 ? Math.PI / 2 : -Math.PI / 2) }
}

// The crew fishing on a dock's stands. `caption(unit)` is written over each head.
export function buildCrewStands(scene, dock, units, caption = (u) => prog.unitName('crew', u)) {
  const group = new Group()
  scene.add(group)
  units.filter((u) => prog.unitDef('crew', u)).slice(0, SUMMON.crewSlots).forEach((u, i) => {
    const holder = new Group()
    const spot = crewSpot(dock, i)
    holder.position.copy(spot.position)
    holder.rotation.y = spot.yaw
    const model = buildCrew(prog.unitDef('crew', u), prog.variantOf(u))
    model.scale.setScalar(1.1 * (1 + (SIZES[prog.sizeOf(u)].scale - 1) * 0.5))
    model.traverse((o) => (o.castShadow = o.isMesh))
    holder.add(model)
    const tag = label(caption(u), 1.05, { color: '#b8ff8a', outline: '#14321a' })
    tag.position.y = 3.6 * model.scale.y
    holder.add(tag)
    group.add(holder)
  })
  return group
}
export function disposeCrewStands(scene, group) {
  if (!group) return
  group.traverse((o) => {
    if (!o.isSprite) return
    o.material.map.dispose()
    o.material.dispose()
  })
  scene.remove(group)
}

const FOLLOW = [[-1.9, 1.4], [1.9, 1.4], [0, 2.6]] // behind the player: (right, back)

export function makePet(scene, unit, i, at) {
  const def = prog.unitDef('pet', unit)
  if (!def) return null // a kind this build doesn't know
  const model = buildPet(def, prog.variantOf(unit))
  model.userData.size = 0.85 * SIZES[prog.sizeOf(unit)].scale
  model.scale.setScalar(model.userData.size)
  model.position.set(at.x, at.y, at.z)
  model.traverse((o) => (o.castShadow = o.isMesh))
  scene.add(model)
  return { model, phase: i * 2.1 }
}
export const disposePet = (scene, pet) => scene.remove(pet.model)

const target = new Vector3()
export function followPets(pets, P, facing, dt, t) {
  const sin = Math.sin(facing)
  const cos = Math.cos(facing)
  pets.forEach((e, i) => {
    const [right, back] = FOLLOW[i % FOLLOW.length]
    target.set(P.x - sin * back - cos * right, P.y, P.z - cos * back + sin * right)
    const m = e.model
    const dx = target.x - m.position.x
    const dz = target.z - m.position.z
    const dist = Math.hypot(dx, dz)
    if (dist > 18) m.position.copy(target)
    else m.position.lerp(target, 1 - Math.exp(-6 * dt))
    const moving = dist > 0.25
    m.position.y = P.y + Math.abs(Math.sin(t * (moving ? 9 : 2.4) + e.phase)) * (moving ? 0.35 : 0.08)
    const want = moving ? Math.atan2(dx, dz) : facing
    m.rotation.y += Math.atan2(Math.sin(want - m.rotation.y), Math.cos(want - m.rotation.y)) * (1 - Math.exp(-8 * dt))
  })
}

export function createCompanions(scene, player) {
  let pets = [] // { model, phase }
  let crew = null
  let signature = ''

  function rebuild() {
    const p = prog.equippedUnits('pet')
    const c = prog.equippedUnits('crew')
    const sig = [p, c].map((list) => list.map((u) => `${u.kind}:${u.tier}`).join()).concat(home.dock).join('|')
    if (sig === signature) return
    signature = sig
    for (const e of pets) disposePet(scene, e)
    pets = p.map((u, i) => makePet(scene, u, i, player.renderPosition)).filter(Boolean)
    disposeCrewStands(scene, crew)
    crew = buildCrewStands(scene, home.dock, c, (u) => `${prog.unitName('crew', u)}\n${formatMoney(prog.unitPower('crew', u) * prog.payoutMult())}/s`)
  }
  onHome(rebuild)
  prog.onProg(rebuild)
  rebuild()

  let t = 0
  return {
    // After a server save replaces the local one.
    refresh: rebuild,
    update(dt) {
      t += dt
      followPets(pets, player.renderPosition, player.facing, dt, t)
      crew?.children.forEach((h, i) => {
        h.children[0].position.y = Math.abs(Math.sin(t * 2 + i * 1.3)) * 0.05
      })
    },
  }
}
