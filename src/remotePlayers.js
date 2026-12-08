// The other players in the room (net.js -> server WorldState.players), each drawn with their own
// Bloxity look, name + profile picture, emote, chat bubble, pets and fishing pose. Diffed against
// the roster every frame, so joins / leaves need no events.
import * as THREE from 'three'
import { NET } from './config.js'
import { net } from './net.js'
import { serverNow } from './market.js'
import { attachChatBubble, onChat, reportPlayer, setRoomPlayers } from './bloxity.js'
import { buildDefaultCharacter } from './avatar/character.js'
import { buildAvatar, parseLook } from './avatar/build.js'
import { disposeAnimator, makeAnimator } from './avatar/animator.js'
import { createEmotePlayer } from './avatar/emotes.js'
import { PoseBuffer } from './avatar/rig.js'
import { POSES } from './fishing/poses.js'
import { createGear } from './fishing/gear.js'
import { disposePet, followPets, makePet } from './companions.js'
import { createNameTag } from './nametag.js'

const angleDelta = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
const POSE_OF = { ready: 'hold', charging: 'windup', casting: 'rod', diving: 'rod', hooked: 'rod', reeling: 'reel', reveal: 'cheer', lost: 'slump' }
const TAG_Y = 2.3 // m above the feet, at the least
const BUBBLE_GAP = 0.65 // bubble above the name tag
const box = new THREE.Box3()

// How high the look reaches above its feet (tall hair and hats), so the tag clears it.
function topOf(avatar, group) {
  group.updateMatrixWorld(true)
  box.setFromObject(avatar)
  const top = box.max.y - group.position.y
  return Number.isFinite(top) ? Math.min(top, 5) : 0
}

// Another player's look may carry textures of its own: free them with the rig.
function disposeMaterials(root) {
  root.traverse((o) => {
    if (!o.isMesh) return
    for (const m of [].concat(o.material)) {
      m.map?.dispose()
      m.dispose()
    }
  })
}

class Remote {
  constructor(parent) {
    this.parent = parent
    this.group = new THREE.Group()
    this.group.visible = false
    parent.add(this.group)
    this.avatar = null
    this.built = null // { dispose() } from buildAvatar
    this.animator = null
    this.emotes = createEmotePlayer()
    this.emoteKey = ''
    this.gear = createGear()
    this.target = new PoseBuffer()
    this.lookJson = ''
    this.generation = 0
    this.petKey = ''
    this.pets = []
    this.tag = createNameTag()
    this.tag.sprite.position.y = TAG_Y
    this.group.add(this.tag.sprite)
    this.bubble = null
    this.placed = false
    this.vy = 0
    this.time = Math.random() * 10
    this.setAvatar(buildDefaultCharacter())
  }

  dropAvatar() {
    if (!this.avatar) return
    this.group.remove(this.avatar)
    disposeAnimator(this.animator)
    if (!this.built) return
    this.built.dispose()
    disposeMaterials(this.avatar)
  }

  setAvatar(next, built = null) {
    this.dropAvatar()
    this.avatar = next
    this.built = built
    this.group.add(next)
    this.gear.onAvatar(next) // both bind while the rig is in its bind pose
    this.emotes.setAvatar(next)
    this.animator = makeAnimator(next)
    this.tag.sprite.position.y = Math.max(TAG_Y, topOf(next, this.group) + 0.25)
    this.emoteKey = '' // replayed on the new rig
  }

  async syncLook(json) {
    if (json === this.lookJson) return
    this.lookJson = json
    const mine = ++this.generation
    const built = await buildAvatar(parseLook(json))
    if (mine !== this.generation) return built.dispose()
    this.setAvatar(built.group, built)
  }

  syncPets(key) {
    if (key === this.petKey) return
    this.petKey = key
    for (const pet of this.pets) disposePet(this.parent, pet)
    this.pets = key
      .split(',')
      .slice(0, 3)
      .map((entry, i) => {
        const [kind, tier] = entry.split(':')
        return makePet(this.parent, { kind, tier: Number(tier) || 0 }, i, this.group.position)
      })
      .filter(Boolean)
  }

  update(p, dt) {
    this.time += dt
    this.syncLook(p.look)

    const g = this.group
    const k = this.placed ? 1 - Math.exp(-NET.remoteLerp * dt) : 1
    const prevY = g.position.y
    g.position.x += (p.x - g.position.x) * k
    g.position.y += (p.y - g.position.y) * k
    g.position.z += (p.z - g.position.z) * k
    g.rotation.y += angleDelta(g.rotation.y, p.yaw) * k
    this.vy = this.placed && dt > 0 ? this.vy + ((g.position.y - prevY) / dt - this.vy) * Math.min(1, dt * 10) : 0
    this.placed = true
    this.syncPets(p.pets)
    this.tag.set(p.username || 'Player', p.pfp)

    const pose = POSES[POSE_OF[p.fishing]]
    const anim = this.animator
    if (anim) {
      if (pose) this.target.applyDefinition(pose)
      anim.overlayWeight += ((pose ? 1 : 0) - anim.overlayWeight) * (1 - Math.exp(-10 * dt))
      anim.overlay.lerpBetween(anim.overlay, this.target, 1 - Math.exp(-9 * dt))
      anim.update(dt, { grounded: p.grounded, speed: p.speed, verticalVelocity: this.vy, turn: 0 })
    }
    this.gear.handMagnet.visible = p.fishing === 'ready' || p.fishing === 'charging'
    this.gear.rod.visible = !!pose && !this.gear.handMagnet.visible

    const key = p.emote ? `${p.emote}|${p.emoteAt}` : ''
    if (key !== this.emoteKey) {
      this.emoteKey = key
      if (key) this.emotes.play(p.emote, Math.max(0, (serverNow() - p.emoteAt) / 1000))
      else this.emotes.stop()
    }
    this.emotes.update(dt)
    followPets(this.pets, g.position, g.rotation.y, dt, this.time)
  }

  setVisible(on) {
    this.group.visible = on
    for (const pet of this.pets) pet.model.visible = on
  }

  say(message) {
    this.bubble?.remove()
    this.bubble = attachChatBubble(THREE, this.group, message, { height: this.tag.sprite.position.y + BUBBLE_GAP })
  }

  dispose() {
    this.generation++
    this.bubble?.remove()
    for (const pet of this.pets) disposePet(this.parent, pet)
    this.parent.remove(this.group)
    this.dropAvatar()
    this.tag.dispose()
  }
}

// `localTarget` is the local player's own character group, for their chat bubble.
export function createRemotePlayers(scene, localTarget) {
  const root = new THREE.Group()
  scene.add(root)
  const remotes = new Map() // sessionId -> Remote
  const known = new Set() // sessionIds already reported to Boxity (join toasts)
  let room = null
  let arrived = false // the room's first roster has been reported
  let localBubble = null

  onChat((message) => {
    if (message.isLocalPlayer) {
      localBubble?.remove()
      localBubble = attachChatBubble(THREE, localTarget, message, { height: Math.max(TAG_Y, topOf(localTarget, localTarget) + 0.25) })
      return
    }
    const id = String(message.userId || '').replace(/^legion_/, '')
    if (!id) return
    net.players?.forEach((p, sid) => {
      if (p.bid === id) remotes.get(sid)?.say(message)
    })
  })

  function clear() {
    for (const r of remotes.values()) r.dispose()
    remotes.clear()
    known.clear()
    arrived = false
    setRoomPlayers([])
  }

  return {
    update(dt, viewer) {
      if (net.room !== room) {
        room = net.room
        clear()
      }
      const players = net.players
      if (!players) return
      const near = []
      const here = new Set()
      const names = []
      let synced = false
      players.forEach((p, id) => {
        synced = true
        if (id === net.sessionId) return
        here.add(id)
        if (p.username) names.push(p.username)
        if (!known.has(id) && p.username) {
          known.add(id)
          reportPlayer(p.username, !arrived) // already there when we joined
        }
        if (p.placed) near.push({ id, p, d: Math.hypot(p.x - viewer.x, p.z - viewer.z) })
      })
      if (synced) arrived = true
      setRoomPlayers(names) // the Esc menu's list (the SDK sends it only when it changes)
      for (const id of known) if (!here.has(id)) known.delete(id)
      // Nearest first, capped, so a full room does not drown the frame rate.
      near.sort((a, b) => a.d - b.d)
      const keep = new Set()
      for (const { id, p, d } of near.slice(0, NET.maxRemotes)) {
        keep.add(id)
        let r = remotes.get(id)
        if (!r) remotes.set(id, (r = new Remote(root)))
        const visible = d < NET.remoteRange
        r.setVisible(visible)
        if (visible) r.update(p, dt)
        else {
          r.placed = false // skip the work; snap into place when back in range
          r.group.position.set(p.x, p.y, p.z)
        }
      }
      for (const [id, r] of remotes) {
        if (keep.has(id)) continue
        r.dispose()
        remotes.delete(id)
      }
    },
  }
}
