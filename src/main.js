import { ACESFilmicToneMapping, Clock, Group, PCFSoftShadowMap, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer } from 'three'
import { CAMERA, graphicsPreset, RENDER } from './config.js'
import * as bloxity from './bloxity.js'
import { inputState, install as installInput, onKey, requestLock } from './input.js'
import { installTouch } from './touch.js'
import { createPlayerBody, interpolate as interpolatePlayer, player, resetPlayer, respawn } from './player.js'
import { setCameraSensitivity, syncYawToPlayer, update as updateCamera } from './camera.js'
import { onModeChanged, toggleMode } from './modes.js'
import { bodyCount, initPhysics, stepPhysics } from './physics.js'
import { createLighting } from './lighting.js'
import { createWorld } from './world.js'
import { buildDocks } from './docks.js'
import { createPostFx } from './postfx.js'
import { setNeonBloom } from './propkit.js'
import { buildDefaultCharacter } from './avatar/character.js'
import { buildAvatar, cleanLook } from './avatar/build.js'
import { applyProportions } from './avatar/loader.js'
import { createEmotePlayer } from './avatar/emotes.js'
import { createRemotePlayers } from './remotePlayers.js'
import { createNeighbours } from './neighbours.js'
import { createLeaderboards } from './leaderboards.js'
import { home, onHome, spawnOf } from './home.js'
import { createFpsMeter } from './fps.js'
import { knobs, onKnobs } from './knobs.js'
import { modal } from './shop/modal.js'
import { sfx, setMuted, setVolume } from './fishing/audio.js'
import { disposeAnimator, makeAnimator } from './avatar/animator.js'
import { createMagnetShop } from './shop/magnetShop.js'
import { createSellShop } from './shop/sellShop.js'
import { createDockUpgrade } from './shop/dockUpgrade.js'
import { onServer, sendEmote, sendLook, sendPose, startNet } from './net.js'
import { createStalls } from './shop/stalls.js'
import { isShowroomOpen, renderShowroom, updateShowroom } from './shop/showroom.js'
import { createCompanions } from './companions.js'
import * as prog from './progression.js'
import { onEconomy, onOffline } from './economy.js'
import * as save from './fishing/save.js'
import { createFishing } from './fishing/fishing.js'
import { showWelcome } from './ui/rewardWindows.js'
// After fishing.js: loading ui/frame.js before the HUD would trip the windows' import cycle.
import { createSocialBar } from './ui/social.js'
import { createDisplayStands } from './shop/displayStands.js'

// Boot order: Bloxity SDK -> renderer -> Rapier (async wasm) -> ground + sky + lighting,
// player body -> avatar (async, swaps in when ready) -> loop. The SDK is optional at every step.
let lighting = null
let renderer = null
let postfx = null

const fps = createFpsMeter()

// Settings come from the portal's settings menu (or their defaults offline).
function applySetting(key, value) {
  if (key === 'camera_sensitivity') setCameraSensitivity(value)
  else if (key === 'master_volume') setVolume(value)
  else if (key === 'show_fps') fps.show(value)
  else if (key === 'background_transparency') document.documentElement.style.setProperty('--bx-panel-alpha', Math.min(1, value + 0.1))
  else if (key === 'graphics_quality' && renderer) {
    const next = graphicsPreset(value)
    renderer.shadowMap.enabled = next.shadows
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, next.dpr))
    lighting?.setShadows(next)
    postfx?.configure(next)
    setNeonBloom(next.bloom)
    postfx?.setSize(window.innerWidth, window.innerHeight)
  }
}
bloxity.onSetting(applySetting)
bloxity.init()

// --- Renderer ---------------------------------------------------------------
const preset = graphicsPreset(bloxity.settings.graphics_quality)
renderer = new WebGLRenderer({ antialias: preset.antialias, powerPreference: 'high-performance' })
renderer.outputColorSpace = SRGBColorSpace
renderer.toneMapping = ACESFilmicToneMapping
renderer.toneMappingExposure = RENDER.exposure
renderer.shadowMap.enabled = preset.shadows
renderer.shadowMap.type = PCFSoftShadowMap
renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.dpr))
document.body.appendChild(renderer.domElement)
installInput(() => bloxity.showMenu(), renderer.domElement) // Esc opens the portal menu

const scene = new Scene()
const camera = new PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far)
postfx = createPostFx(renderer, scene, camera)
postfx.configure(preset)

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight)
  postfx.setSize(window.innerWidth, window.innerHeight)
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize)
resize()

for (const key of Object.keys(bloxity.settings)) applySetting(key, bloxity.settings[key])

// --- Physics + ground + sky --------------------------------------------------
bloxity.loadingStep('Starting physics')
await initPhysics()

lighting = createLighting(scene, renderer, preset)
const world = createWorld(scene) // the sea and clouds
const docks = buildDocks(scene) // the plaza and its eight docks
createPlayerBody()
syncYawToPlayer()

// --- Fishing: cast, dive, reel, reveal + the HUD (fishing/) ---------------------------
const fishing = createFishing({
  scene,
  camera,
  renderer,
  docks,
  player,
  preset,
  respawn: () => respawn(),
  getAnimator: () => animator,
  playerName: () => {
    const n = bloxity.displayName()
    return n === 'Offline' ? 'You' : n
  },
})

// --- Player avatar ----------------------------------------------------------
// The Bloxity base rig (player.glb; procedural fallback if it fails), dressed
// with the signed-in player's equipped cosmetics and body proportions. It
// rebuilds on customizer edits and sign-in/out.
const playerGroup = new Group()
scene.add(playerGroup)
let avatar = null
let animator = null
let generation = 0
let avatarReady = false
let built = null // the current look's { custom, dispose() }
const emotes = createEmotePlayer()

function setAvatar(next) {
  if (avatar) playerGroup.remove(avatar)
  disposeAnimator(animator)
  avatar = next
  playerGroup.add(avatar)
  fishing.onAvatar(avatar) // binds the hand (magnet, rod) while the rig is in its bind pose
  const playing = emotes.id
  emotes.setAvatar(avatar) // and so does this
  animator = makeAnimator(avatar)
  if (playing) emotes.play(playing)
}

setAvatar(buildDefaultCharacter()) // visible immediately; replaced once the rig loads

async function loadAvatar() {
  // The SDK fires twice per change (optimistic + confirmed); only the newest load may land.
  const mine = ++generation
  sendLook()
  try {
    const next = await buildAvatar(cleanLook(bloxity.getLook()))
    if (mine !== generation) return next.dispose()
    built?.dispose()
    built = next
    setAvatar(next.group)
  } finally {
    if (mine === generation) avatarReady = true
  }
}

let wearer = null // whose look is loaded (account id, or guest)
function nameMyDock() {
  const name = bloxity.displayName()
  docks.setOwner(home.dock, name === 'Offline' ? 'Player' : name)
}
bloxity.subscribeAuth((s) => {
  nameMyDock()
  const now = s.user ? String(s.user._id || s.user.username) : `guest:${s.guest?.username ?? ''}`
  if (now !== wearer) {
    wearer = now
    loadAvatar() // also runs once at start to swap in the real rig
  }
})
bloxity.onAvatarChanged(loadAvatar)
bloxity.onProportionsChanged(() => {
  if (!built?.custom) applyProportions(avatar, bloxity.getProportions())
  sendLook()
})
bloxity.onRespawnRequest(respawn)

// --- Emotes (Boxity's picker), the other players, ads, mouse -----------------------------
function stopEmote() {
  if (!emotes.id) return
  emotes.stop()
  sendEmote('')
}
const canEmote = () => fishing.state === 'free' || fishing.state === 'ready'
bloxity.onEmote((id) => {
  if (!id || !canEmote()) return stopEmote()
  emotes.play(id)
  sendEmote(id)
})
const remotes = createRemotePlayers(scene, playerGroup)
const socialBar = createSocialBar((t) => fishing.hud.toast(t)) // login, friends, invite, avatar: own host only
const neighbours = createNeighbours(scene, docks) // everyone's dock: names, floors, crew
// The server gave us another dock: go there if we are still at the old one's spawn.
const SPAWN_REACH = 8 // m
onHome((_, previous) => {
  docks.setOwner(previous, null) // open until someone else is given it
  nameMyDock()
  const was = spawnOf(previous)
  if (!player.locked && Math.hypot(player.position.x - was.x, player.position.z - was.z) < SPAWN_REACH) respawn()
})

// An ad break covers the game: freeze it and mute until it ends.
let adBreak = false
bloxity.onAdBreak((on) => {
  adBreak = on
  setMuted(on)
  if (on) document.exitPointerLock?.()
})
bloxity.onPointerLock((locked) => (locked ? requestLock() : document.exitPointerLock?.()))
bloxity.onBadge((badge) => {
  sfx.coins(12)
  fishing.hud.toast(`Ribbon earned: ${badge?.name ?? ''}`)
})

// --- Modes + keys --------------------------------------------------------------
onModeChanged((mode) => {
  playerGroup.visible = mode !== 'player' // first person: you are the camera
})
onKey('KeyV', toggleMode)
onKey('KeyN', () => lighting.toggleDayNight())
onKey('KeyR', respawn)
installTouch({ mode: toggleMode, day: () => lighting.toggleDayNight(), respawn })

// The Magnet and Sell stalls on the plaza + their windows; progress synced with the backend.
const magnetShop = createMagnetShop(scene)
const sellShop = createSellShop(scene)
const dockUpgrade = createDockUpgrade(docks, (t) => fishing.hud.toast(t)) // floors bought at the dock's upgrade board
const displayStands = createDisplayStands(scene, docks, dockUpgrade, (t) => fishing.hud.toast(t)) // treasure on the dock's stands
const stalls = createStalls(scene) // eggs, crew, fuse machine, merchant, upgrades + rebirth shop
createLeaderboards(scene) // Richest, Rebirths, Discoveries
const companions = createCompanions(scene, player) // equipped pets and crew

// What the dock earned while away, known once the server's save loads.
const welcomeBack = (pay) => showWelcome(pay) // the WELCOME BACK window (src/ui/rewardWindows.js)
onOffline(welcomeBack)
onEconomy((reason) => reason === 'load' && companions.refresh())
onServer('replaced', () => fishing.hud.toast('Your account is playing somewhere else. Reload to play here.'))
onServer('serverError', () => fishing.hud.toast("Couldn't load your save, so nothing is being saved. Reload to try again."))
startNet()
// Boxity events: the multipliers are read where they apply (progression.js, player.js).
let eventTime = knobs.timeOfDay
onKnobs(() => {
  if (knobs.timeOfDay === eventTime) return
  eventTime = knobs.timeOfDay
  if (lighting.isNight() !== (eventTime === 'night')) lighting.toggleDayNight()
})

// --- Loop -------------------------------------------------------------------
const clock = new Clock()
let shownLoading = true
let readySince = 0

renderer.setAnimationLoop(() => {
  if (adBreak) return void clock.getDelta()
  const dt = Math.min(clock.getDelta(), 0.1) // clamp huge frames (tab switch, breakpoint)
  const elapsed = clock.elapsedTime

  stepPhysics(dt) // runs the player controller + world at the fixed rate, interpolates bodies
  interpolatePlayer()
  fishing.update(dt) // before the camera (it takes the mouse while fishing) and the animator (overlay pose)

  const p = player.renderPosition
  playerGroup.position.set(p.x, p.y, p.z)
  playerGroup.rotation.y = player.facing
  animator?.update(dt, {
    grounded: player.grounded,
    speed: Math.hypot(player.velocity.x, player.velocity.z),
    verticalVelocity: player.velocity.y,
    turn: 0,
  })
  if (emotes.id && (inputState.move.x || inputState.move.z || !player.grounded || !canEmote())) stopEmote()
  emotes.update(dt)
  sendPose(player, fishing.state)
  neighbours.update()
  remotes.update(dt, playerGroup.position)
  fps.update(dt)
  socialBar?.update(canEmote() && !isShowroomOpen()) // out of the way while fishing or shopping
  if (!shownLoading) bloxity.adWindow(!!modal.current) // every window and the showroom set it

  updateCamera(camera, dt)
  fishing.applyCamera(camera, dt)
  world.update(dt, elapsed)
  lighting.update(dt, playerGroup.position)
  magnetShop.update(dt)
  sellShop.update(dt)
  prog.tickProgression(dt, fishing.state !== 'free')
  player.speedScale = prog.walkMult()
  companions.update(dt)
  stalls.update(dt, (potion) => fishing.hud.toast(`${potion.name} in stock at the Merchant!`))
  dockUpgrade.update(dt)
  displayStands.update(dt)
  if (isShowroomOpen()) {
    updateShowroom(dt, elapsed)
    renderShowroom(renderer)
  } else postfx.render()

  // Loading ends once the scene has drawn and the avatar has had its chance (max ~5 s).
  if (shownLoading) {
    readySince += dt
    if (avatarReady || readySince > 5) {
      shownLoading = false
      bloxity.notifyFirstFrame()
    }
  }
})

window.addEventListener('beforeunload', bloxity.teardown)

// Dev-only console hook, e.g. __game.teleport(-24, 0, 6, Math.PI / 2)
if (import.meta.env.DEV) {
  const teleport = (x, y, z, facing = player.facing) => {
    resetPlayer({ x, y, z }, facing)
    syncYawToPlayer()
  }
  // ui: the HUD windows (src/ui/), e.g. __game.ui.dailyWin.open(); rewards / save / prog for test state.
  const ui = { ...(await import('./ui/bagWindow.js')), ...(await import('./ui/unitsWindow.js')), ...(await import('./ui/rewardWindows.js')), rewards: await import('./ui/rewards.js'), save, prog }
  window.__game = { fishing, docks, player, scene, renderer, camera, postfx, bodies: bodyCount, toggleMode, teleport, ui }
}
