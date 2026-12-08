// Colyseus link to Cast-a-magnet-backend (room "world"): loads and saves the player's
// progress (economy.js snapshot), shares this player with the others in the room (look, pose,
// pets, emote; remotePlayers.js draws them) and receives the treasure market (market.js), the
// Daily Login calendar (ui/rewards.js), the leaderboards (leaderboards.js) and Boxity event
// knobs. Never throws and never blocks play: with no server (or an unreachable one) the game
// runs offline. This is the only save: nothing is stored in the browser.
import { Client } from '@colyseus/sdk'
import { NET, SERVER_URL } from './config.js'
import {
  authState, canResolveServer, displayName, environment, getLook, getPfp, getToken, launchRoomId, locateRoom,
  onEnvironmentChanged, reportParty, resolveServerEndpoint, subscribeAuth, updateRoom,
} from './bloxity.js'
import { applySave, claimSave, onEconomy, snapshot } from './economy.js'
import { applyMarket, serverNow } from './market.js'
import { applyKnobs } from './knobs.js'
import { displays, dockFloors, equippedUnits } from './progression.js'
import { home } from './home.js'

export const net = {
  room: null,
  connected: false,
  hydrated: false,
  replaced: false,
  get sessionId() {
    return this.room?.sessionId ?? null
  },
  get players() {
    return this.room?.state?.players ?? null
  },
}

// --- Identity: signed-in players use their Bloxity id, everyone else a guest id (never saved).
function guestId() {
  const make = () => `guest-${Math.random().toString(36).slice(2, 10)}`
  try {
    let id = sessionStorage.getItem('cam-guest')
    if (!id) sessionStorage.setItem('cam-guest', (id = make()))
    return id
  } catch {
    return make()
  }
}
const GUEST = guestId()
function identity() {
  const u = authState.user
  const id = u && (u._id || u.id || u.userId || u.uid)
  // `token` is what the server trusts; `userId` only says signed in or guest.
  return { userId: id ? String(id) : GUEST, username: displayName() === 'Offline' ? 'Player' : displayName(), pfp: getPfp() || '', token: getToken() }
}

// --- What the others see --------------------------------------------------------------
const LOOK_MAX = 3000 // backend LOOK_MAX_LEN
function lookJson() {
  const look = getLook()
  const json = look ? JSON.stringify(look) : ''
  return json.length <= LOOK_MAX ? json : ''
}

let sentLook = null
let sentRest = null
const unitsKey = (kind) => equippedUnits(kind).map((u) => `${u.kind}:${u.tier}`).join(',')
// Call after the avatar, proportions, pets, crew, dock floors or displayed treasure change.
export function sendLook() {
  if (!net.connected) return
  const look = lookJson()
  const rest = { pets: unitsKey('pet'), crew: unitsKey('crew'), floors: dockFloors(), stands: displays().map((d) => `${d.s}:${d.id}:${d.mutation}`).join(',') }
  const key = JSON.stringify(rest)
  if (look === sentLook && key === sentRest) return
  sentLook = look
  sentRest = key
  send('look', { look, ...rest })
}

let lastPose = ''
let lastPoseAt = 0
// Throttled to NET.poseHz; skips repeats while standing still.
export function sendPose(player, fishing) {
  if (!net.connected) return
  const now = performance.now()
  if (now - lastPoseAt < 1000 / NET.poseHz) return
  lastPoseAt = now
  const r = (n) => Math.round(n * 100) / 100
  const msg = { x: r(player.position.x), y: r(player.position.y), z: r(player.position.z), yaw: r(player.facing), speed: r(Math.hypot(player.velocity.x, player.velocity.z)), grounded: player.grounded, fishing }
  const key = JSON.stringify(msg)
  if (key === lastPose) return
  lastPose = key
  send('pose', msg)
}

export function sendEmote(id) {
  if (net.connected) send('emote', { id })
}

// --- Saving -------------------------------------------------------------------------
let lastSaved = ''
let saveTimer = 0
let firstDirty = 0
let sentId = ''
// What was last in sync, to keep play from a dropped connection: whose save, when the link
// went (server clock) and whether anything changed since.
let syncedId = ''
let droppedAt = 0
let unsynced = false
// The server holds a dropped session this long (its RECONNECT_SECONDS) and then stamps
// lastSeen, so anything later than this was written by a session somewhere else.
const DROP_SLACK_MS = 25000

function send(type, payload) {
  try {
    net.room?.send(type, payload)
  } catch (err) {
    console.warn('[net] send failed', type, err)
  }
}

export function saveNow() {
  clearTimeout(saveTimer)
  saveTimer = 0
  firstDirty = 0
  if (!net.connected || !net.hydrated || sentId.startsWith('guest-')) return
  const snap = JSON.stringify(snapshot())
  if (snap === lastSaved) return
  lastSaved = snap
  send('saveProgress', JSON.parse(snap))
}

function scheduleSave() {
  if (!net.connected || !net.hydrated) {
    unsynced = true
    return
  }
  const now = performance.now()
  if (!firstDirty) firstDirty = now
  clearTimeout(saveTimer)
  saveTimer = setTimeout(saveNow, Math.min(NET.saveDebounce * 1000, Math.max(0, firstDirty + NET.saveMaxWait * 1000 - now)))
}

// --- Other features' messages ---------------------------------------------------------
const serverListeners = new Map() // type -> Set(fn)
const lastMessage = new Map() // type -> payload, replayed to a listener that registers late
function dispatch(type, msg) {
  lastMessage.set(type, msg)
  for (const fn of serverListeners.get(type) ?? []) {
    try {
      fn(msg)
    } catch (err) {
      console.warn('[net] listener threw', type, err)
    }
  }
}
// fn(payload) for every `type` message from the server (and the latest one, if already here).
// Returns an unsubscribe.
export function onServer(type, fn) {
  if (!serverListeners.has(type)) serverListeners.set(type, new Set())
  serverListeners.get(type).add(fn)
  if (!type.endsWith('Result') && lastMessage.has(type)) fn(lastMessage.get(type))
  return () => serverListeners.get(type).delete(fn)
}
// Sends to the server; false when there is no connection.
export function sendServer(type, payload) {
  if (!net.connected) return false
  send(type, payload)
  return true
}

// --- Connection -----------------------------------------------------------------------
const signedIn = () => !!sentId && !sentId.startsWith('guest-')

// The local state is now what we play on: allow saving.
function hydrate(push) {
  net.hydrated = true
  syncedId = sentId
  unsynced = false
  droppedAt = 0
  if (push) {
    lastSaved = ''
    saveNow()
  } else lastSaved = JSON.stringify(snapshot()) // what the server holds: don't echo it back
}

function attach(room) {
  net.room = room
  net.connected = true
  hadDock = true
  sentLook = sentRest = null
  lastPose = ''
  sendLook()
  // The pause menu groups the players who report the SAME string, and friend invites carry it:
  // the bare room id. (A "<relay>~<room>" form differs per player, as each gets their own relay.)
  updateRoom(room.roomId)
  reportParty(room.roomId)
  room.onMessage('progress', (doc) => {
    // Reconnected after a drop with unsent play, and nothing else wrote the save meanwhile:
    // ours is the newer one.
    if (unsynced && droppedAt && syncedId === sentId && !(doc.lastSeen > droppedAt + DROP_SLACK_MS)) return hydrate(true)
    if (signedIn()) claimSave(sentId)
    applySave(doc)
    hydrate(false)
  })
  room.onMessage('noProgress', () => {
    // New account, guest or no database: keep the local state (unless it is another
    // account's) and push it as the first save.
    if (signedIn()) claimSave(sentId)
    hydrate(true)
  })
  room.onMessage('replaced', () => {
    net.replaced = true // this account is now playing elsewhere: don't fight it
    net.hydrated = false
    dispatch('replaced', {})
  })
  room.onMessage('serverError', () => {
    net.hydrated = false // the save exists but could not be read: never overwrite it
    console.warn('[net] the server could not read the saved progress; saving is off this session')
    dispatch('serverError', {})
  })
  room.onMessage('market', applyMarket)
  // Messages other features listen for (onServer).
  for (const t of ['daily', 'dailyResult', 'adRewardResult', 'leaderboard']) room.onMessage(t, (msg) => dispatch(t, msg))
  room.onMessage('knobs', applyKnobs)
  room.onLeave(() => {
    if (net.room !== room) return
    if (net.hydrated) droppedAt = serverNow()
    net.room = null
    net.connected = false
    net.hydrated = false
    updateRoom('')
    if (!net.replaced) setTimeout(connect, 3000)
  })
}

// The room an invite or the Join button asked for (?roomId=), tried once.
let launch = launchRoomId()
let playUrl = ''
let hadDock = false

async function joinLaunchRoom(options) {
  const id = launch
  launch = ''
  if (!id) return false
  try {
    const at = SERVER_URL ? { endpoint: SERVER_URL, roomId: id.split('~').pop() } : await locateRoom(id)
    if (!at) return false
    attach(await new Client(at.endpoint).joinById(at.roomId, options))
    return true
  } catch (err) {
    console.info('[net] that room is gone or full; matchmaking instead', err?.message ?? err)
    return false
  }
}

let connecting = false
async function connect() {
  if (!(SERVER_URL || canResolveServer()) || connecting || net.connected) return
  connecting = true
  try {
    const id = identity()
    sentId = id.userId
    // A rejoin asks for the dock we already have.
    const options = { ...id, look: lookJson(), dock: hadDock ? home.dock : undefined }
    playUrl = environment().playUrl
    if (await joinLaunchRoom(options)) return
    const at = SERVER_URL ? { endpoint: SERVER_URL } : await resolveServerEndpoint(signedIn() ? id.userId : '')
    attach(await new Client(at.endpoint).joinOrCreate('world', options))
  } catch (err) {
    console.info('[net] server unreachable; playing offline', err?.message ?? err)
    setTimeout(connect, NET.retry * 1000)
  } finally {
    connecting = false
  }
}

export function startNet() {
  onEconomy((reason) => {
    sendLook() // equipped pets and crew, dock floors
    if (reason !== 'init' && reason !== 'load') scheduleSave()
  })
  // Told a different platform after connecting: move to that one.
  onEnvironmentChanged(() => {
    if (!SERVER_URL && net.connected && environment().playUrl !== playUrl) net.room.leave()
  })
  let started = false
  subscribeAuth((s) => {
    if (!s.ready && !started && canResolveServer()) return // wait for auth on Bloxity
    if (!started) {
      started = true
      return void connect()
    }
    if (!net.connected) return
    const id = identity()
    sendLook()
    if (id.userId === sentId) return send('identify', { username: id.username, pfp: id.pfp })
    saveNow() // under the old id, before switching
    net.hydrated = false
    sentId = id.userId
    send('identify', id)
  })
  window.addEventListener('beforeunload', saveNow)
  // Leave on purpose, so the others don't see a ghost while the server waits for a reconnect.
  window.addEventListener('pagehide', () => {
    saveNow()
    net.room?.leave()
  })
  document.addEventListener('visibilitychange', () => document.hidden && saveNow())
}
