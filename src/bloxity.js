// The Bloxity (Legion) SDK facade. Every SDK call goes through here. Nothing
// here may throw when the SDK is missing: a blocked sdk.bloxity.io leaves the
// game fully playable on the default avatar and keyboard controls.
// Docs: https://docs.bloxity.io/#html5
import { GAME_SLUG, GAME_TITLE, SETTINGS, DEV_MODE, LEADERBOARDS, NET, coerceSetting } from './config.js'

export function sdk() {
  if (DEV_MODE) return null
  return (typeof window !== 'undefined' && window.Legion && window.Legion.SDK) || null
}

// --- Environment (docs: never guess it; production when nothing was told) -------
const PROD_ENV = {
  env: 'prod',
  apiUrl: 'https://api.bloxity.io',
  playUrl: 'https://play.bloxity.io',
  portalUrl: 'https://bloxity.io',
  staticUrl: 'https://static.bloxity.io',
}
export function environment() {
  try {
    const told = sdk()?.environment?.() ?? window.BLOXITY_ENV
    if (told?.apiUrl) return { ...PROD_ENV, ...told }
  } catch {
    // Older SDK builds have no environment().
  }
  return PROD_ENV
}

// --- State --------------------------------------------------------------
export const settings = {}
for (const key of Object.keys(SETTINGS)) settings[key] = coerceSetting(key, SETTINGS[key].def)

// `user` is only written from onUserChanged (re-reading getUser()). `ready`
// flips once auth has settled so the signed-in avatar load isn't pre-empted.
export const authState = { ready: false, user: null, guest: null }

let latestEquipped = null
let latestProportions = null
const avatarListeners = new Set()
const proportionListeners = new Set()
const authListeners = new Set()
const settingListeners = new Set()
const respawnListeners = new Set()
const unsubscribers = []

function emit(listeners, ...args) {
  for (const fn of listeners) {
    try {
      fn(...args)
    } catch (err) {
      console.warn('[bloxity] listener threw', err)
    }
  }
}

// Fires on any customizer change (may fire twice: optimistic, then confirmed;
// keep handlers idempotent). Each returns an unsubscribe.
export function onAvatarChanged(fn) {
  avatarListeners.add(fn)
  return () => avatarListeners.delete(fn)
}
export function onProportionsChanged(fn) {
  proportionListeners.add(fn)
  return () => proportionListeners.delete(fn)
}
export function subscribeAuth(fn) {
  authListeners.add(fn)
  fn(authState)
  return () => authListeners.delete(fn)
}
// fn(key, value) on every change of a SETTINGS key (already coerced).
export function onSetting(fn) {
  settingListeners.add(fn)
  return () => settingListeners.delete(fn)
}
// The portal's own pause-menu "Respawn" button.
export function onRespawnRequest(fn) {
  respawnListeners.add(fn)
  return () => respawnListeners.delete(fn)
}

// --- Auth ---------------------------------------------------------------
// The SDK fires onUserChanged immediately with a null user, then again once the
// portal handshake answers; a null user only settles auth after a grace period.
const GUEST_SETTLE_MS = 2500
let settleTimer = null

function settleAuth() {
  settleTimer = null
  if (authState.ready) return
  authState.ready = true
  emit(authListeners, authState)
}

function onUser() {
  const SDK = sdk()
  const user = SDK ? SDK.auth.getUser() : null
  latestEquipped = null // a different account's equip event must not linger
  latestProportions = null

  if (user || authState.ready) {
    if (settleTimer) clearTimeout(settleTimer)
    settleTimer = null
    authState.ready = true
  } else if (!settleTimer) {
    settleTimer = setTimeout(settleAuth, GUEST_SETTLE_MS)
  }
  authState.user = user
  try {
    authState.guest = user || typeof SDK.auth.getGuest !== 'function' ? null : SDK.auth.getGuest()
  } catch {
    authState.guest = null
  }
  emit(authListeners, authState)
}

// Name for the HUD badge.
export function displayName() {
  const u = authState.user
  if (u) return u.displayName || u.username || u.name || 'Player'
  const g = authState.guest
  if (g) return g.displayName || g.username || g.name || 'Guest'
  return sdk() ? 'Guest' : 'Offline'
}

// The player's Bloxity profile picture (user, else the guest's derived one) as an absolute
// http(s) URL, '' when there is none. Relative paths resolve against the CDN (staticUrl).
export function getPfp() {
  const raw = authState.user?.pfp || authState.guest?.pfp
  if (typeof raw !== 'string' || !raw) return ''
  try {
    const url = new URL(raw, environment().staticUrl)
    return /^https?:$/.test(url.protocol) ? url.href : ''
  } catch {
    return ''
  }
}

// --- Init ---------------------------------------------------------------
let initialised = false

export function init() {
  if (initialised) return
  initialised = true

  const SDK = sdk()
  if (!SDK) {
    if (DEV_MODE) console.info('[bloxity] VITE_DEV_MODE=true: skipping SDK/CDN, running on the default avatar')
    else console.info('[bloxity] SDK not loaded: running offline on the default avatar')
    authState.ready = true
    emit(authListeners, authState)
    return
  }

  try {
    const onLocalhost = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)
    SDK.init(onLocalhost ? { gameSlug: GAME_SLUG, portalUrl: 'https://bloxity.io' } : { gameSlug: GAME_SLUG })
    SDK.game.loadingStep(`Loading ${GAME_TITLE}`)

    for (const key of Object.keys(SETTINGS)) {
      const off = SDK.settings.listen(key, (raw) => {
        const next = coerceSetting(key, raw)
        if (settings[key] === next) return
        settings[key] = next
        emit(settingListeners, key, next)
      })
      if (typeof off === 'function') unsubscribers.push(off)
    }
    SDK.settings.triggerAll?.()

    unsubscribers.push(SDK.auth.onUserChanged(onUser))

    if (typeof SDK.avatar?.onAvatarChanged === 'function') {
      unsubscribers.push(
        SDK.avatar.onAvatarChanged((equipped) => {
          // The event payload wins over getEquipped(), which can lag the event.
          if (equipped && typeof equipped === 'object') latestEquipped = equipped
          emit(avatarListeners)
        }),
      )
    }
    if (typeof SDK.avatar?.onProportionsChanged === 'function') {
      unsubscribers.push(
        SDK.avatar.onProportionsChanged((proportions) => {
          if (proportions && typeof proportions === 'object') latestProportions = proportions
          emit(proportionListeners)
        }),
      )
    }

    unsubscribers.push(
      SDK.player.onEvent((event, data) => {
        if (event === 'respawn_request') emit(respawnListeners)
        else if (event === 'play_emote' && typeof data === 'string') emit(emoteListeners, data)
        else if (event === 'stop_emote') emit(emoteListeners, '')
        else if (event === 'pointer_lock_changed') emit(pointerListeners, !!data)
      }),
    )
    initFeatures(SDK)

    SDK.game.loadingStep('Building the docks')
  } catch (err) {
    console.warn('[bloxity] init failed; running without the SDK', err)
    authState.ready = true
    emit(authListeners, authState)
  }
}

export function loadingStep(text) {
  try {
    sdk()?.game.loadingStep(text)
  } catch {
    // Non-fatal.
  }
}

let announcedFirstFrame = false

// Call once the scene has rendered: tells the portal loading is done.
export function notifyFirstFrame() {
  if (announcedFirstFrame) return
  announcedFirstFrame = true
  const SDK = sdk()
  if (!SDK) return
  try {
    SDK.game.loadingEnd()
    SDK.game.gameplayStart()
  } catch {
    // Non-fatal.
  }
}

export function teardown() {
  for (const off of unsubscribers.splice(0)) {
    try {
      off()
    } catch {
      // Tearing down anyway.
    }
  }
  try {
    sdk()?.game.gameplayEnd()
  } catch {
    // Non-fatal.
  }
}

// --- Avatar accessors (null when the SDK is unavailable or the call throws) ---
export function getEquippedAvatar() {
  if (latestEquipped) return latestEquipped
  try {
    return sdk()?.avatar.getEquipped() ?? null
  } catch {
    return null
  }
}

// { height, shoulderWidth, armLength, legOffsetX, torsoScaleX, neckHeight,
// headScale }, normalised around 1.0; loader.js applyProportions() consumes it.
export function getProportions() {
  try {
    const current = sdk()?.avatar.getProportions()
    return latestProportions ? { ...current, ...latestProportions } : current ?? null
  } catch {
    return latestProportions
  }
}

// Skin texture URL with the worn face, shirt and pants already drawn on.
export function getSkinTextureUrl() {
  try {
    const url = sdk()?.avatar?.getSkinTextureUrl?.()
    return typeof url === 'string' && url ? url : null
  } catch {
    return null
  }
}

// --- Game server ------------------------------------------------------
// Bloxity hosting has no fixed socket URL: the matchmaker picks a pod with room (or wakes one) and
// the SDK returns its endpoint (the dev channel reaches the dev backend, prod the prod one). Each
// endpoint is pinned to one pod, so net.js builds a new Client per resolve.
export function canResolveServer() {
  try {
    return typeof sdk()?.net?.resolveEndpoint === 'function'
  } catch {
    return false
  }
}
// { endpoint, relayRoomId }: relayRoomId is the matchmaker relay pinning the pod (the endpoint is
// {playUrl}/v1/ws/<relayRoomId>). Rejects (net.js retries with backoff) when the matchmaker can't answer.
export async function resolveServerEndpoint(userId) {
  const { endpoint, roomId, cold } = await sdk().net.resolveEndpoint(GAME_SLUG, userId ? { userId } : undefined)
  if (cold) console.info('[net] waking up a server...')
  return { endpoint, relayRoomId: roomId }
}

// The ?roomId= the page was opened with: the game page's Open Rooms Join button (a bare Colyseus
// room id) or a friend invite (what updateRoom() reported: "<relayRoomId>~<colyseusRoomId>").
export function launchRoomId() {
  try {
    return new URLSearchParams(location.search).get('roomId') || ''
  } catch {
    return ''
  }
}

// Where a launch room lives: { endpoint, roomId, relayRoomId }, or null when it is gone, full or
// can't be found. A bare id needs the matchmaker's cross-pod directory (a plain joinById through
// any relay would usually land on another pod); a relay~room id is joined through its relay.
export async function locateRoom(id) {
  const playUrl = sdk() ? environment().playUrl : ''
  if (!playUrl || !id) return null
  const base = playUrl.replace(/\/$/, '')
  const [relay, roomId] = id.includes('~') ? id.split('~', 2) : ['', id]
  if (relay) return { endpoint: `${base.replace(/^http/i, 'ws')}/v1/ws/${encodeURIComponent(relay)}`, roomId, relayRoomId: relay }
  const res = await fetch(`${base}/v1/dir/${encodeURIComponent(GAME_SLUG)}/list`)
  const rooms = res.ok ? (await res.json())?.rooms ?? [] : []
  const r = rooms.find((r) => r.colyseusRoomId === roomId && !r.locked && r.players < r.maxPlayers)
  return r ? { endpoint: r.joinUrl, roomId: r.colyseusRoomId, relayRoomId: r.relayRoomId } : null
}

// Reports the room this player is in ('' = not in a joinable room), so the portal's friend invites
// land in it.
export function updateRoom(roomId) {
  try {
    sdk()?.game?.updateRoom?.(roomId)
  } catch {
    // Ignore.
  }
}

// --- Platform features ----------------------------------------------------
const emoteListeners = new Set()
const pointerListeners = new Set()
const chatListeners = new Set()
const adListeners = new Set()
const badgeListeners = new Set()
const on = (set) => (fn) => {
  set.add(fn)
  return () => set.delete(fn)
}
export const onEmote = on(emoteListeners) // fn(emoteId), '' = stop
export const onPointerLock = on(pointerListeners) // fn(locked): the portal took / gave back the mouse
export const onChat = on(chatListeners) // fn({ userId, text, isLocalPlayer, ... })
export const onAdBreak = on(adListeners) // fn(true) when an ad covers the game, fn(false) after
export const onBadge = on(badgeListeners) // fn(badge) when a Game Ribbon is earned

// Everything announced on boot, right after init(). Each call on its own: an older SDK
// missing one namespace must not stop the others.
function initFeatures(SDK) {
  const attempt = (fn) => {
    try {
      const off = fn()
      if (typeof off === 'function') unsubscribers.push(off)
    } catch (err) {
      console.warn('[bloxity] feature unavailable', err)
    }
  }
  attempt(() => SDK.game.registerFeature?.('emotes'))
  attempt(() => SDK.party?.enable?.({ maxPartySize: NET.roomSize }))
  attempt(() => SDK.chat?.onMessage?.((m) => m && emit(chatListeners, m)))
  attempt(() => SDK.leaderboard?.define?.(LEADERBOARDS))
  attempt(() => SDK.ads?.declareScreens?.({ gameplay: {} }))
  attempt(() => SDK.ads?.onBreakStart?.(() => emit(adListeners, true)))
  attempt(() => SDK.ads?.onBreakEnd?.(() => emit(adListeners, false)))
  attempt(() => SDK.badges?.onEarned?.((b) => emit(badgeListeners, b)))
}

// The speech bubble over a character (Boxity draws the chat itself). Returns { remove() }.
export function attachChatBubble(THREE, target, message, options) {
  try {
    const chat = sdk()?.chat
    return chat?.attachBubble(THREE, target, chat.bubbleText(message), options) ?? null
  } catch {
    return null
  }
}

let shownWindow = null
// No ads over the game's windows: an open one takes the banners down and is never reported as an
// ad screen (Boxity puts banners, and may play a break, on a reported 'panel').
export function adWindow(open) {
  if (open === shownWindow) return
  shownWindow = open
  try {
    if (open) sdk()?.ads?.hideScreen?.()
    else sdk()?.ads?.screen?.('gameplay')
  } catch {
    // Ignore.
  }
}

export function adsAvailable() {
  try {
    return !!sdk()?.ads?.isAvailable?.()
  } catch {
    return false
  }
}
// { status: 'completed' | ..., rewardToken? }; only 'completed' earns the reward.
export async function showRewardedAd(placement) {
  try {
    return (await sdk()?.ads?.showRewarded?.(placement)) ?? { status: 'disabled' }
  } catch {
    return { status: 'error' }
  }
}

// The access token the game server verifies; '' when there is none.
export function getToken() {
  try {
    return sdk()?.auth?.getToken?.() || ''
  } catch {
    return ''
  }
}

// What this player wears, as the other clients receive it: { k: outfit key, e: equipped ids,
// p: proportions }. Ids only, never URLs. Guests have a look too.
export function getLook() {
  const equipped = getEquippedAvatar() ?? authState.user?.avatar ?? authState.guest?.avatar
  const proportions = getProportions() ?? equipped?.proportions ?? null
  if (!equipped && !proportions) return null
  const e = {}
  for (const [key, id] of Object.entries(equipped ?? {})) if (key !== 'proportions' && id != null) e[key] = String(id)
  let k = ''
  try {
    k = sdk()?.avatar?.getOutfitKey?.() || ''
  } catch {
    // The manual avatar path needs no key.
  }
  return { k, e, p: proportions }
}

// The other players' names, which the pause menu (Esc) lists for this server. The SDK skips an
// unchanged list; [] when not in a room.
export function setRoomPlayers(names) {
  try {
    sdk()?.game?.setRoomPlayers?.(names)
  } catch {
    // Ignore.
  }
}

// The room's join toasts: Boxity shows one only when that player is a friend.
export function reportPlayer(name, wasAlreadyThere) {
  try {
    sdk()?.game?.[wasAlreadyThere ? 'playerInRoom' : 'playerJoined']?.(name)
  } catch {
    // Ignore.
  }
}

// A party launched from Boxity: say which room we landed in (Boxity seats hosted games itself).
export async function reportParty(roomId) {
  try {
    const party = await sdk()?.party?.getLaunch?.()
    if (party) sdk().party.joined(roomId)
  } catch {
    // Not a party launch.
  }
}

// The embedded handshake can tell the environment after init.
export function onEnvironmentChanged(fn) {
  try {
    const off = sdk()?.onEnvironmentChanged?.(fn)
    if (typeof off === 'function') unsubscribers.push(off)
  } catch {
    // Ignore.
  }
}

// --- Outside the Boxity page (ui/social.js) ------------------------------------
// True when the game runs on its own host. Inside bloxity.io (always an iframe) Boxity draws
// login, friends, invite and the avatar editor itself, so the game must not.
export function standalone() {
  try {
    const SDK = sdk()
    return !!SDK && !SDK.portal.isInIframe()
  } catch {
    return false
  }
}

const quietly = async (fn, otherwise) => {
  try {
    return (await fn()) ?? otherwise
  } catch (err) {
    console.warn('[bloxity] call failed', err)
    return otherwise
  }
}
// Call straight from a click: browsers block a popup opened later.
export const login = () => quietly(() => sdk()?.auth.showAuthPopup(), null)
export const logout = () => quietly(() => sdk()?.auth.logout(), null)
export const getFriends = () => quietly(() => sdk()?.social.getFriends(), [])
export const inviteToRoom = (userId) => quietly(() => sdk()?.social.inviteFriend(userId, GAME_SLUG), false)
export const addFriend = (userId) => quietly(async () => !!(await sdk()?.social.sendFriendRequest(userId))?.success, false)
// What this player owns and wears: { items: [{ id, name, type, iconUrl, owned, equipped }] }.
export const getInventory = () => quietly(() => sdk()?.avatar.getInventory(), { items: [] })
// Wears an owned item, or takes it off; the change comes back through onAvatarChanged.
export const toggleItem = (id) => quietly(() => sdk()?.avatar.toggleItem(id), false)
// A link that drops whoever opens it into our room; '' while we are in none.
export function inviteLink() {
  try {
    const SDK = sdk()
    if (!SDK?.social?.getInviteFriendsLink) return ''
    const link = SDK.social.getInviteFriendsLink({ gameSlug: GAME_SLUG })
    return /[?&]roomId=/.test(link) ? link : ''
  } catch {
    return ''
  }
}
// A friend's picture path -> absolute http(s) URL, '' if unusable.
export function assetUrl(raw) {
  if (typeof raw !== 'string' || !raw) return ''
  try {
    const url = new URL(raw, environment().staticUrl)
    return /^https?:$/.test(url.protocol) ? url.href : ''
  } catch {
    return ''
  }
}

// --- Portal -----------------------------------------------------------
export function showMenu() {
  try {
    sdk()?.portal.showMenu(true)
  } catch {
    // Ignore.
  }
}

// Where Boxity draws its own controls over the game: the toolbar in the top-left corner and
// the chat feed under it, as [{ id, left, top, width, height }] in CSS px. fn runs now and on
// every change (resize, toolbar change). Without the SDK (dev mode, blocked CDN) it gets the
// default footprint the SDK itself assumes until the portal reports, so the HUD is laid out
// the same everywhere. Returns an unsubscribe.
export function onReservedAreas(fn) {
  if (standalone()) {
    // Our account bar (ui/social.css); the full width on phones, where the HUD sits under it.
    const own = () => fn([{ id: 'toolbar', left: 0, top: 0, width: window.innerWidth < 640 ? window.innerWidth : 232, height: 58 }])
    window.addEventListener('resize', own)
    own()
    return () => window.removeEventListener('resize', own)
  }
  try {
    const off = sdk()?.ui?.onReservedAreasChange?.((areas) => fn(Array.isArray(areas) ? areas : []))
    if (typeof off === 'function') return off
  } catch {
    // Fall back to the estimate below.
  }
  const update = () => fn(estimatedReservedAreas(window.innerWidth, window.innerHeight))
  window.addEventListener('resize', update)
  update()
  return () => window.removeEventListener('resize', update)
}

// The SDK's estimate (legion-sdk ui.estimatedAreas): an 8 px margin round one row of buttons,
// the whole width on narrow phones, and the chat feed under it.
function estimatedReservedAreas(w, h) {
  const compact = w < 640 || h <= 500
  const toolbarHeight = 16 + (w < 640 ? 32 : w < 768 ? 40 : 44)
  const chatWidth = compact ? Math.min(w * 0.7, 260) : Math.min(w * 0.8, 360)
  return [
    { id: 'toolbar', left: 0, top: 0, width: Math.min(w, w < 480 ? w : 330), height: toolbarHeight },
    { id: 'chat', left: 0, top: toolbarHeight, width: Math.round(chatWidth + 8), height: compact ? 140 : 180 },
  ]
}
