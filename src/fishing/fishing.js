import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  Quaternion,
  RingGeometry,
  Sprite,
  SpriteMaterial,
  Vector3,
} from 'three'
import { FISHING, MUTATIONS_INFO, WATER } from '../config.js'
import { inputState, setClickClaim } from '../input.js'
import { PoseBuffer } from '../avatar/rig.js'
import { paintSoftDot } from '../textures.js'
import { neon } from '../propkit.js'
import { sfx } from './audio.js'
import { Particles, createSnow, setParticleScale } from './fx.js'
import { Rope } from './rope.js'
import { createUnderwater } from './underwater.js'
import { createHud } from './hud.js'
import { RARITIES, buildItemModel, buildMagnetModel, chanceAtLeast, formatMoney, rollCatch } from './items.js'
import * as save from './save.js'
import { POSES } from './poses.js'
import { home } from '../home.js'
import { standSpot } from '../displays.js'
import { createGear } from './gear.js'
import * as prog from '../progression.js'
import { crewWin, petsWin } from '../ui/unitsWindow.js'
import { rebirthWin } from '../ui/rewardWindows.js'
import { openMagnetShop } from '../shop/magnetShop.js'
import { onSale, openSellShop } from '../shop/sellShop.js'

// The core loop, one state machine:
//   free      walking around (the FISHING SPOT mat is the way in)
//   ready     standing on a mat: hold the mouse button (or the CAST button) to charge
//   charging  the luck meter ping-pongs 1.00x..2.00x; release to throw
//   casting   the magnet arcs from the hand into the ice hole
//   diving    under the ice: the magnet falls 40 m, steered through luck gates
//   hooked    it hits the bottom and grabs something: "SOMETHING HOOKED!"
//   reeling   tap fast to pull the marker to Treasure before it drifts to Lost
//   reveal    the treasure rises out of the hole with its catch card
//   lost      it got away; back to ready
// The tutorial then points at a display stand; putting a treasure on one completes it (its
// instruction line and Skip button go away).

const DV = FISHING.dive
const deg = (d) => (d * Math.PI) / 180

// Overlay poses (character space: +X swings a limb backward).
const ACTIVE = new Set(['charging', 'casting', 'diving', 'hooked', 'reeling', 'reveal', 'lost'])

export function createFishing({ scene, camera, renderer, docks, player, getAnimator, respawn, preset, playerName }) {
  const hud = createHud({
    base: () => {
      if (ACTIVE.has(state)) return
      sfx.whoosh()
      hud.flash(() => respawn())
    },
    sell: () => sell(),
    skipTutorial: () => endTutorial(true),
    shop: () => openShop(),
    rebirth: () => !ACTIVE.has(state) && rebirthWin.open(),
    pets: () => !ACTIVE.has(state) && petsWin.open(),
    crew: () => !ACTIVE.has(state) && crewWin.open(),
    castDown: () => beginCharge(),
    castUp: () => releaseCharge(),
    tap: () => tap(),
  })

  // --- Scene pieces ---------------------------------------------------------------------
  const k = preset.particles ?? 1
  const sparks = new Particles(scene, Math.round(900 * Math.max(0.4, k)), { additive: true, sparkle: true })
  const glowFx = new Particles(scene, Math.round(900 * Math.max(0.4, k)), { additive: true })
  const drops = new Particles(scene, Math.round(700 * Math.max(0.4, k)), { additive: false })
  const snow = createSnow(scene, Math.round(2600 * k))
  const under = createUnderwater(scene)
  const rope = new Rope(scene)

  const flyMagnet = buildMagnetModel(0.62) // the thrown one
  flyMagnet.visible = false
  scene.add(flyMagnet)
  const diveMagnet = buildMagnetModel(1.25)
  diveMagnet.rotation.z = Math.PI // hangs bend-up from the rope
  const diveMagnetRoot = new Group()
  diveMagnetRoot.add(diveMagnet)
  diveMagnetRoot.visible = false
  scene.add(diveMagnetRoot)
  const diveGlow = new Sprite(new SpriteMaterial({ map: new CanvasTexture(paintSoftDot(64)), color: '#7fd8ff', transparent: true, opacity: 0.55, blending: AdditiveBlending, depthWrite: false }))
  diveGlow.scale.setScalar(3.4)
  diveMagnetRoot.add(diveGlow)

  const gear = createGear() // the held magnet and the rod (gear.js)
  const { handMagnet, rod, rodTip, onAvatar } = gear

  // Splash rings on the hole.
  const ringGeo = new RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2)
  const rings = Array.from({ length: 4 }, () => {
    const m = new Mesh(ringGeo, new MeshBasicMaterial({ color: '#e8faff', transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }))
    m.visible = false
    scene.add(m)
    return { m, t: 1, life: 1, r0: 1, r1: 3 }
  })
  let ringNext = 0
  function ring(p, r0, r1, life = 0.7, color = '#e8faff') {
    const r = rings[ringNext]
    ringNext = (ringNext + 1) % rings.length
    r.m.position.set(p.x, p.y + 0.06, p.z)
    r.m.material.color.set(color)
    r.m.visible = true
    Object.assign(r, { t: 0, life, r0, r1 })
  }

  // Reveal: beam + halo.
  const beamMat = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })
  const beam = new Mesh(new CylinderGeometry(1.1, 1.6, 14, 32, 1, true).translate(0, 7, 0), beamMat)
  beam.visible = false
  scene.add(beam)
  const halo = new Sprite(new SpriteMaterial({ map: new CanvasTexture(paintSoftDot(128)), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }))
  halo.visible = false
  scene.add(halo)
  let revealModel = null

  // Tutorial arrow over the player's own mat, then over a display stand.
  const arrow = new Group()
  const arrowMat = neon('#ffd23a', 2.2)
  arrow.add(new Mesh(new ConeGeometry(0.7, 1.1, 4).rotateX(Math.PI).translate(0, 0.55, 0), arrowMat))
  arrow.add(new Mesh(new CylinderGeometry(0.22, 0.22, 1.2, 8).translate(0, 1.6, 0), arrowMat))
  const arrowRing = new Mesh(new RingGeometry(2.4, 2.8, 48).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.6, blending: AdditiveBlending, depthWrite: false }))
  arrow.visible = arrowRing.visible = false
  scene.add(arrow, arrowRing)

  // --- State ---------------------------------------------------------------------------------
  let state = 'free'
  let stateTime = 0
  let spot = null // docks.spots entry being fished
  const H = new Vector3() // hole centre (water level)
  const fwd = new Vector3() // player -> hole, horizontal
  const right = new Vector3()
  let chargeT = 0
  let chargeV = 0
  let castLuck = 1
  let luck = 1
  let goodStreak = 0
  const castFrom = new Vector3()
  let depth = 0
  let fallSpeed = 0
  let mx = 0
  let mvx = 0
  let catchNow = null
  let reelP = 0.5
  let reelRatio = 0
  let surgeT = 0
  let strainT = 0
  let yank = 0
  let revealStart = 0
  let isNewCatch = false
  let pendingDive = false
  let shake = 0
  let tutorial = !save.tutorialDone()
  const savedFog = { color: new Color(), near: 0, far: 0, saved: false }

  const poseTarget = new PoseBuffer()

  function setState(next) {
    state = next
    stateTime = 0
    hud.setPhase(next === 'lost' ? 'reeling' : next === 'casting' ? 'casting' : next)
    document.body.classList.toggle('fishing', ACTIVE.has(next))
    player.locked = ACTIVE.has(next)
    updateTip()
  }

  // The tutorial's last step: a catch is in the bag and nothing is on display yet.
  const placing = () => tutorial && (state === 'free' || state === 'ready') && save.getBag().length > 0

  // The nearest ground stand, leaving out the last row (the upgrade board's prompt covers it).
  function tutorialStand() {
    let best = null
    let bestDist = Infinity
    for (let s = 0; s < prog.floorSlots() - 2; s++) {
      const at = standSpot(home.dock, s).position
      const dist = Math.hypot(player.position.x - at.x, player.position.z - at.z)
      if (dist < bestDist) {
        best = at
        bestDist = dist
      }
    }
    return { x: best.x, y: 0, z: best.z }
  }

  function updateTip() {
    if (!tutorial) return hud.setTip(null)
    const touch = hud.isTouch()
    if (placing()) {
      hud.setTip(`Walk to a stand and ${touch ? 'tap the prompt' : 'press E'} to place your treasure!`)
      return hud.setTutorialActive(true)
    }
    const tips = {
      free: 'Walk to the FISHING SPOT on your dock!',
      ready: touch ? 'Hold CAST and release to cast' : 'Hold Left Mouse Button and release to cast',
      charging: null,
      casting: null,
      diving: touch ? 'Steer with the joystick through GREEN gates!' : 'Steer with A / D through GREEN gates!',
      hooked: null,
      reeling: null,
      reveal: null,
      lost: null,
    }
    hud.setTip(tips[state] ?? null)
    hud.setTutorialActive(true)
  }

  function endTutorial(skipped) {
    if (!tutorial) return
    tutorial = false
    save.finishTutorial()
    hud.setTip(null)
    hud.setTutorialActive(false)
    if (!skipped) hud.toast('Tutorial complete! Your treasure now earns money.')
  }

  const checkPlaced = () => prog.displays().length && endTutorial(false)
  prog.onProg(checkPlaced)

  // A server save can arrive with the tutorial already done (or another account's reset).
  save.onRecords(() => {
    if (!tutorial || !save.tutorialDone()) return
    tutorial = false
    hud.setTip(null)
    hud.setTutorialActive(false)
  })

  // --- Money & selling -------------------------------------------------------------------------
  save.onMoney((m) => hud.setMoney(m))
  hud.setBagCount(save.getBag().length)
  save.onBag(() => hud.setBagCount(save.getBag().length))
  // SELL (top bar / Bag) opens the Sell window (shop/sellShop.js), same as the stall.
  function sell() {
    if (ACTIVE.has(state)) return
    hud.closePanel()
    openSellShop()
  }
  onSale(() => {
    const p = player.renderPosition
    sparks.burst({ x: p.x, y: p.y + 1.4, z: p.z, count: 50, speed: 7, spread: 0.6, up: 1.4, gravity: 9, drag: 1.2, life: 1.1, size: 0.45, color: ['#ffd23a', '#ffe98a', '#7dea5c'], bright: 1.6 })
  })

  function openShop() {
    openMagnetShop()
  }

  // --- Input -----------------------------------------------------------------------------------
  setClickClaim((e) => {
    if (e.pointerType !== 'mouse') return false
    if (state === 'ready' && !hud.panelOpen) {
      beginCharge()
      return true
    }
    if (state === 'reeling' || state === 'reveal' || state === 'charging') {
      if (state !== 'charging') tap()
      return true
    }
    return ACTIVE.has(state)
  })
  window.addEventListener('pointerup', (e) => {
    if (e.button === 0 && state === 'charging' && e.pointerType === 'mouse') releaseCharge()
  })
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return
    if (e.code === 'Space' || e.code === 'Enter') {
      if (state === 'reeling' || state === 'reveal') tap()
    }
  })
  window.addEventListener('blur', () => {
    if (state === 'charging') releaseCharge()
  })

  function beginCharge() {
    if (state !== 'ready') return
    if (save.bagFull()) {
      sfx.error()
      hud.toast('Your bag is full! Sell some treasure first.')
      return
    }
    setState('charging')
    chargeT = 0
    sfx.chargeStart()
  }

  function releaseCharge() {
    if (state !== 'charging') return
    sfx.chargeStop()
    if (stateTime < 0.12) {
      // A tap, not a hold: wind down again.
      setState('ready')
      return
    }
    castLuck = FISHING.charge.min + (FISHING.charge.max - FISHING.charge.min) * chargeV
    luck = castLuck * (save.getMagnet().luck || 1) * prog.bonusLuck()
    sfx.cast(chargeV)
    // The magnet leaves the hand.
    if (gear.hand) gear.hand.getWorldPosition(castFrom)
    else castFrom.set(player.renderPosition.x, player.renderPosition.y + 1.5, player.renderPosition.z)
    flyMagnet.position.copy(castFrom)
    flyMagnet.visible = true
    handMagnet.visible = false
    setState('casting')
  }

  function tap() {
    if (state === 'reveal') {
      if (stateTime > 1.8) finishReveal() // not before the card has been seen (fast tappers run on from the reel)
      return
    }
    if (state !== 'reeling' || stateTime < 0.15) return
    reelP = Math.max(0, reelP - FISHING.reel.tap * prog.reelPower())
    yank = 1
    sfx.reelTap(reelP)
    hud.reelTapFx()
    shake = Math.max(shake, 0.08)
    drops.burst({ x: H.x, y: H.y + 0.1, z: H.z, count: 8, speed: 4, spread: 0.35, up: 1.6, gravity: 16, drag: 0.5, life: 0.7, size: 0.2, color: '#eaf8ff', jitter: 0.8 })
    if (Math.random() < 0.35) ring(H, 0.3, 1.8, 0.5)
    if (reelP <= 0) {
      hud.setReel(0, false)
      win()
    }
  }

  // --- Phase helpers -------------------------------------------------------------------------------
  function startDive() {
    under.setDepth(prog.ropeDepth())
    under.layoutGates()
    under.show(H.x, H.z)
    depth = 0
    fallSpeed = DV.startSpeed
    mx = 0
    mvx = 0
    goodStreak = 0
    diveMagnetRoot.visible = true
    flyMagnet.visible = false
    snow.points.visible = false
    rod.visible = true
    sfx.diveStart()
    hud.setDiveLuck(luck, false)
    hud.setDepth(0, maxDepth())
    if (!savedFog.saved && scene.fog) {
      savedFog.color.copy(scene.fog.color)
      savedFog.near = scene.fog.near
      savedFog.far = scene.fog.far
      savedFog.saved = true
    }
    setState('diving')
    snapCamera = true
  }

  function endDive() {
    under.hide()
    under.clearGates()
    diveMagnetRoot.visible = false
    snow.points.visible = true
    sfx.diveStop()
    if (savedFog.saved && scene.fog) {
      scene.fog.color.copy(savedFog.color)
      scene.fog.near = savedFog.near
      scene.fog.far = savedFog.far
      savedFog.saved = false
    }
  }

  const maxDepth = () => Math.min(prog.ropeDepth(), under.deepest)

  function hookIt() {
    // The Rebirth Shop's Mutation Chance and the Merchant's potions raise a mutation's odds.
    const chanceOf = (m) =>
      (MUTATIONS_INFO[m].chance + (m === 'frozen' && stormActive() ? FISHING.weather.frozenBonus : 0)) * prog.mutationMult() * prog.potionMutation(m)
    // Bad-luck protection (FISHING.pity): the counters move when a catch lands (win()).
    const PT = FISHING.pity
    const pity = save.prog().pity
    const castL = Math.max(FISHING.luckFloor, luck)
    let minTier = save.discoveredCount() === 0 ? PT.firstMinTier : 0
    if (pity.rare >= 0 && pity.rare + 1 >= PT.rareWithin) minTier = Math.max(minTier, 2)
    if (pity.legend + 1 >= PT.legendaryTimes / chanceAtLeast(castL, PT.legendaryTier)) minTier = Math.max(minTier, PT.legendaryTier)
    catchNow = rollCatch(castL, chanceOf, minTier)
    const strength = save.getMagnet().strength
    reelRatio = Math.min(1.4, catchNow.kg / strength)
    hud.setVs(catchNow.kg, strength)
    hud.setStatus('SOMETHING HOOKED!', 'g-yellow', true)
    hud.flash(() => {
      endDive()
      setState('hooked')
      snapCamera = true
      sfx.hookedSting()
      ring(H, 0.4, 3, 0.8)
      drops.burst({ x: H.x, y: H.y, z: H.z, count: 30, speed: 6, spread: 0.3, up: 1.8, gravity: 16, drag: 0.4, life: 1, size: 0.3, color: '#eaf8ff', jitter: 1.4 })
    })
  }

  function startReel() {
    reelP = FISHING.reel.start
    surgeT = 0
    const d = FISHING.difficulty.find((x) => reelRatio < x.below)
    hud.setStatusColor(d.label, d.color)
    hud.setReel(reelP, false)
    setState('reeling')
  }

  function win() {
    const c = catchNow
    const tier = RARITIES[c.rarity].tier
    const pity = save.prog().pity
    pity.rare = pity.rare < 0 || tier >= 2 ? -1 : pity.rare + 1
    pity.legend = tier >= FISHING.pity.legendaryTier ? 0 : pity.legend + 1
    prog.markChanged('pity')
    isNewCatch = save.discover(c.id, c.mutation)
    save.addToBag(c)
    save.recordHourCatch(c)
    const r = RARITIES[c.rarity]
    revealModel = buildItemModel(c.id, c.mutation, 2.4)
    revealModel.position.set(H.x, H.y - 1.5, H.z)
    scene.add(revealModel)
    beam.position.set(H.x, H.y, H.z)
    beamMat.color.set(r.color)
    beam.visible = true
    halo.material.color.set(r.color)
    halo.visible = true
    sfx.splash(1.2)
    sfx.win(r.tier)
    setTimeout(() => sfx.sparkle(), 300)
    ring(H, 0.5, 5, 0.9, r.color)
    ring(H, 0.3, 3, 0.6)
    drops.burst({ x: H.x, y: H.y, z: H.z, count: 60, speed: 9, spread: 0.3, up: 1.8, gravity: 18, drag: 0.3, life: 1.3, size: 0.35, color: '#eaf8ff', jitter: 1.6 })
    const tierBoost = 1 + r.tier * 0.5
    sparks.burst({ x: H.x, y: H.y + 1.5, z: H.z, count: Math.round(50 * tierBoost), speed: 8, spread: 1, up: 1, gravity: 2, drag: 1.4, life: 1.6, size: 0.6, color: [r.color, '#ffffff'], bright: 2 })
    if (r.tier >= 2) drops.burst({ x: H.x, y: H.y + 3, z: H.z, count: 40 * r.tier, speed: 10, spread: 0.5, up: 1.2, gravity: 9, drag: 1.2, life: 2.2, size: 0.28, color: ['#ff4f62', '#ffd23a', '#4fb8ff', '#7dea5c', '#c47bff'] })
    rope.visible = false
    hud.showCard(c, isNewCatch, save.discoveredCount())
    setState('reveal')
    revealStart = 0
    shake = 0.25
  }

  function lose() {
    sfx.lose()
    hud.banner('IT GOT AWAY!', 'g-red')
    rope.visible = false
    setState('lost')
  }

  function finishReveal() {
    if (state !== 'reveal') return
    sfx.pop()
    const from = revealModel.position.clone()
    const startScale = revealModel.scale.x
    const model = revealModel
    revealModel = null
    let t = 0
    // Fly the catch into the player's bag.
    flyAway.push({ model, from, startScale, t })
    beam.visible = false
    halo.visible = false
    hud.setPhase('ready')
    backToSpot()
  }
  const flyAway = []

  function backToSpot() {
    rod.visible = false
    handMagnet.visible = true
    rope.visible = false
    catchNow = null
    setState(spot && spot.onMat(player.position.x, player.position.z, FISHING.spotMargin) ? 'ready' : 'free')
  }

  // --- Weather / catch of the hour ------------------------------------------------------------
  const W = FISHING.weather
  const cycleT = () => (Date.now() / 1000) % W.cycle
  const stormActive = () => cycleT() < W.storm
  let hudTick = 0
  function tickHud() {
    const t = cycleT()
    const storm = t < W.storm
    hud.setWeather(storm ? 'Snowstorm' : 'Light Snow', storm ? W.storm - t : W.cycle - t, storm ? `+${Math.round(W.frozenBonus * 100)}% Frozen` : '')
    const secs = 3600 - ((Date.now() / 1000) % 3600)
    hud.setCatchOfHour(secs, save.bestOfHour(), playerName())
    const magnet = save.getMagnet().luck || 1
    hud.setLuck(magnet * prog.bonusLuck(), magnet, prog.upgradeValue('luck'), prog.petLuck(), prog.potionLuck(), prog.boosts())
  }
  tickHud()

  // --- Camera --------------------------------------------------------------------------------
  const camPos = new Vector3()
  const camLook = new Vector3()
  const wantPos = new Vector3()
  const wantLook = new Vector3()
  let camW = 0
  let snapCamera = true
  const dummy = new PerspectiveCamera() // a camera's lookAt faces -Z, like the real one
  const qChase = new Quaternion()
  const tmp = new Vector3()
  const tmp2 = new Vector3()

  function cameraTargets() {
    const P = player.renderPosition
    switch (state) {
      case 'ready':
      case 'charging':
        wantPos.set(P.x, P.y + 2.5, P.z).addScaledVector(fwd, -4.4).addScaledVector(right, 1.5)
        wantLook.set(P.x, P.y + 1.0, P.z).addScaledVector(fwd, 6).addScaledVector(right, 0.4)
        return 5
      case 'casting':
        wantPos.set(P.x, P.y + 3.4, P.z).addScaledVector(fwd, -5).addScaledVector(right, 1)
        wantLook.copy(flyMagnet.position).lerp(H, 0.5)
        return 4
      case 'diving': {
        const m = diveMagnetRoot.position
        wantPos.set(m.x * 0.6 + H.x * 0.4, m.y + 6.4, m.z + 4.8)
        wantLook.set(m.x * 0.85 + H.x * 0.15, m.y - 4.5, m.z - 1.4)
        return 14
      }
      case 'hooked':
        wantPos.copy(H).addScaledVector(fwd, -5.8).add(tmp.set(0, 4.8, 0))
        wantLook.copy(H).add(tmp.set(0, 0.2, 0))
        return 3
      case 'reeling':
      case 'lost':
        wantPos.set(P.x, P.y + 4.4, P.z).addScaledVector(fwd, -5.6).addScaledVector(right, 0.3)
        wantLook.copy(P).lerp(H, 0.6)
        wantLook.y = H.y + 0.6
        return 3
      case 'reveal':
        wantPos.copy(H).addScaledVector(fwd, -7.4).add(tmp.set(0, 3.1, 0))
        wantLook.copy(H).add(tmp.set(0, 2.2, 0))
        return 3
      default:
        return 4
    }
  }

  // Runs after the chase camera has placed itself: blends toward the fishing view.
  function applyCamera(cam, dt) {
    const active = ACTIVE.has(state)
    camW += ((active ? 1 : 0) - camW) * (1 - Math.exp(-(active ? 3.2 : 2.4) * dt))
    if (camW < 0.002 && !active) {
      snapCamera = true
      return
    }
    if (active) {
      const rate = cameraTargets()
      // Narrow (portrait) screens back the camera off so the same scene fits across.
      const far = Math.max(1, Math.pow(1.3 / cam.aspect, state === 'diving' ? 0.9 : 0.75))
      if (far > 1) wantPos.sub(wantLook).multiplyScalar(far).add(wantLook)
      if (snapCamera) {
        camPos.copy(wantPos)
        camLook.copy(wantLook)
        if (state === 'diving' || state === 'hooked') camW = 1
        snapCamera = false
      } else {
        const t = 1 - Math.exp(-rate * dt)
        camPos.lerp(wantPos, t)
        camLook.lerp(wantLook, t)
      }
    }
    qChase.copy(cam.quaternion)
    dummy.position.copy(camPos)
    dummy.quaternion.identity()
    if (shake > 0) {
      dummy.position.x += (Math.random() - 0.5) * shake
      dummy.position.y += (Math.random() - 0.5) * shake
      shake = Math.max(0, shake - dt * 1.2)
    }
    dummy.lookAt(camLook)
    const w = camW * camW * (3 - 2 * camW)
    cam.position.lerp(dummy.position, w)
    cam.quaternion.copy(qChase).slerp(dummy.quaternion, w)
  }

  // --- Per-frame -----------------------------------------------------------------------------
  let time = 0
  const P2 = new Vector3()

  function locateSpot() {
    const p = player.position
    for (const s of docks.spots) if (s.onMat(p.x, p.z, FISHING.spotMargin)) return s
    return null
  }

  function update(dt) {
    time += dt
    stateTime += dt
    const P = player.renderPosition
    P2.set(P.x, P.y, P.z)
    hud.setTouch(document.body.classList.contains('touch-ui'))

    hudTick -= dt
    if (hudTick <= 0) {
      hudTick = 0.5
      tickHud()
      updateTip()
    }

    // Fishing views own the mouse: no orbiting or zooming the chase cam meanwhile.
    if (ACTIVE.has(state)) {
      if (state === 'diving') mouseSteer += inputState.look.dx * 0.025
      inputState.look.dx = 0
      inputState.look.dy = 0
      inputState.zoom = 0
    }

    // Spot detection (walking on/off the mat).
    if (state === 'free' || state === 'ready') {
      const s = locateSpot()
      if (s && state === 'free') {
        spot = s
        sfx.pop()
        setState('ready')
      } else if (!s && state === 'ready') setState('free')
    }
    if (spot) {
      H.copy(spot.hole)
      H.y = WATER.level + 0.3
      fwd.set(H.x - P.x, 0, H.z - P.z).normalize()
      right.set(-fwd.z, 0, fwd.x)
    }

    // Face the hole while fishing.
    if (ACTIVE.has(state) && spot) {
      const want = Math.atan2(fwd.x, fwd.z)
      const diff = Math.atan2(Math.sin(want - player.facing), Math.cos(want - player.facing))
      player.facing += diff * (1 - Math.exp(-10 * dt))
    }

    switch (state) {
      case 'charging': {
        chargeT += dt
        const ph = (chargeT / FISHING.charge.period) % 2
        chargeV = ph < 1 ? ph : 2 - ph
        chargeV = chargeV * chargeV * (3 - 2 * chargeV)
        hud.setCharge(chargeV, FISHING.charge.min + (FISHING.charge.max - FISHING.charge.min) * chargeV)
        sfx.chargeLevel(chargeV)
        if (gear.hand && Math.random() < chargeV * 0.5) {
          gear.hand.getWorldPosition(tmp)
          glowFx.emit({ x: tmp.x, y: tmp.y, z: tmp.z, vx: (Math.random() - 0.5), vy: 1 + Math.random(), vz: (Math.random() - 0.5), life: 0.5, size: 0.25, color: chargeV > 0.8 ? '#7dff5a' : '#ffd23a', bright: 1.5 })
        }
        break
      }
      case 'casting': {
        const t = Math.min(1, stateTime / FISHING.castTime)
        const e = t
        flyMagnet.position.lerpVectors(castFrom, H, e)
        flyMagnet.position.y += FISHING.castArc * 4 * e * (1 - e)
        flyMagnet.rotation.x += dt * 14
        flyMagnet.rotation.z += dt * 5
        if (gear.hand) {
          gear.hand.getWorldPosition(tmp)
          rope.visible = true
          rope.update(tmp, flyMagnet.position, 0.5 * (1 - t), 0, time)
        }
        if (Math.random() < 0.6) sparks.emit({ x: flyMagnet.position.x, y: flyMagnet.position.y, z: flyMagnet.position.z, life: 0.4, size: 0.3, color: '#ffffff', bright: 1.2 })
        if (t >= 1 && !pendingDive) {
          pendingDive = true
          sfx.splash(1)
          ring(H, 0.4, 3.5, 0.7)
          drops.burst({ x: H.x, y: H.y, z: H.z, count: 50, speed: 8, spread: 0.3, up: 1.8, gravity: 18, drag: 0.3, life: 1.1, size: 0.32, color: '#eaf8ff', jitter: 0.8 })
          glowFx.burst({ x: H.x, y: H.y + 0.3, z: H.z, count: 20, speed: 2, spread: 0.5, life: 0.8, size: 1.2, color: '#bfeaff', bright: 0.8 })
          flyMagnet.visible = false
          rope.visible = false
          setTimeout(() => {
            hud.flash(() => {
              pendingDive = false
              startDive()
            }, '#cfeeff')
          }, 260)
        }
        break
      }
      case 'diving':
        updateDive(dt)
        break
      case 'hooked':
        if (Math.random() < 0.5) drops.emit({ x: H.x + (Math.random() - 0.5) * 2.5, y: H.y, z: H.z + (Math.random() - 0.5) * 2.5, vy: 2 + Math.random() * 3, life: 0.6, size: 0.2, color: '#eaf8ff', gravity: 14 })
        if (stateTime > 0.4 && stateTime - dt <= 0.4) ring(H, 0.3, 2.6, 0.7)
        if (stateTime > 1.5) startReel()
        updateRope(0)
        break
      case 'reeling':
        updateReel(dt)
        break
      case 'lost':
        if (stateTime > 1.8) backToSpot()
        break
      case 'reveal':
        updateReveal(dt)
        break
    }

    // Flying catches into the bag.
    for (let i = flyAway.length - 1; i >= 0; i--) {
      const f = flyAway[i]
      f.t += dt / 0.45
      const t = Math.min(1, f.t)
      f.model.position.lerpVectors(f.from, tmp.set(P.x, P.y + 1.2, P.z), t * t)
      f.model.position.y += Math.sin(t * Math.PI) * 2
      f.model.scale.setScalar(f.startScale * (1 - t * 0.85))
      f.model.rotation.y += dt * 10
      if (t >= 1) {
        scene.remove(f.model)
        sparks.burst({ x: P.x, y: P.y + 1.2, z: P.z, count: 18, speed: 4, life: 0.6, size: 0.35, color: '#ffffff', bright: 1.5 })
        sfx.pop()
        flyAway.splice(i, 1)
      }
    }

    updatePose(dt)

    // Rings.
    for (const r of rings) {
      if (!r.m.visible) continue
      r.t += dt / r.life
      const s = r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - Math.min(1, r.t), 2))
      r.m.scale.set(s, 1, s)
      r.m.material.opacity = Math.max(0, 0.85 * (1 - r.t))
      if (r.t >= 1) r.m.visible = false
    }

    if (spot?.label) spot.label.visible = !['hooked', 'reeling', 'reveal', 'lost'].includes(state)

    // Tutorial arrow: over the player's own mat while walking there, then over a stand.
    const toStand = placing()
    const showArrow = toStand || (tutorial && state === 'free')
    arrow.visible = arrowRing.visible = showArrow
    if (showArrow) {
      const m = toStand ? tutorialStand() : docks.spots[home.dock].mat
      arrow.position.set(m.x, m.y + (toStand ? 4.2 : 3.2) + Math.sin(time * 4) * 0.35, m.z)
      arrow.rotation.y = time * 1.6
      arrowRing.position.set(m.x, m.y + 0.08, m.z)
      const s = 1 + Math.sin(time * 4) * 0.08
      arrowRing.scale.set(s, 1, s)
    }

    sparks.update(dt)
    glowFx.update(dt)
    drops.update(dt)
    under.update(dt, time)
    snow.update(dt, camera.position, stormActive() ? 1 : 0.25)

    if (state === 'diving' && scene.fog) {
      scene.fog.color.set('#1a5596')
      scene.fog.near = 6
      scene.fog.far = 75
    }
  }

  function updateRope(wobble) {
    if (!gear.hand) return
    rodTip.getWorldPosition(tmp)
    tmp2.copy(H)
    tmp2.y += 0.05
    rope.visible = true
    rope.update(tmp, tmp2, wobble > 0 ? 0.05 : 0.35, wobble, time)
  }

  function updateDive(dt) {
    const max = maxDepth()
    fallSpeed = Math.min(DV.speed * prog.fishMult(), fallSpeed + DV.accel * dt)
    const prevY = DV.top - depth
    const bottom = depth >= max
    if (!bottom) depth = Math.min(max, depth + fallSpeed * dt)
    const y = DV.top - depth
    // Steering: keys / stick (move.x) plus mouse drag (look.dx, folded into mvx above).
    const steer = Math.max(-1, Math.min(1, inputState.move.x))
    const want = steer * DV.steerSpeed
    mvx += (want - mvx) * (1 - Math.exp(-8 * dt))
    mx = Math.max(-DV.halfWidth, Math.min(DV.halfWidth, mx + mvx * dt + mouseSteer))
    mouseSteer = 0
    if (Math.abs(mx) >= DV.halfWidth) mvx *= 0.5
    diveMagnetRoot.position.set(H.x + mx, y, H.z)
    diveMagnet.rotation.z = Math.PI - mvx * 0.03 + Math.sin(time * 3) * 0.05
    diveMagnet.rotation.y += dt * 0.8
    diveGlow.material.opacity = 0.4 + Math.sin(time * 6) * 0.1

    // The rope down from the hole in the ice.
    tmp.set(H.x, under.ceilY, H.z)
    tmp2.set(H.x + mx, y + 0.65, H.z)
    rope.visible = true
    rope.update(tmp, tmp2, 0, 0, time)

    // Bubbles trail and drifting motes (they stream past as the magnet falls).
    if (Math.random() < 0.8) glowFx.emit({ x: H.x + mx + (Math.random() - 0.5) * 0.8, y: y + 0.3, z: H.z + (Math.random() - 0.5) * 0.8, vx: (Math.random() - 0.5) * 0.5, vy: 2 + Math.random() * 2, vz: (Math.random() - 0.5) * 0.5, life: 1.2, size: 0.18 + Math.random() * 0.2, color: '#d8f2ff', bright: 0.9 })
    for (let i = 0; i < 2; i++) glowFx.emit({ x: H.x + mx + (Math.random() - 0.5) * 22, y: y - 4 - Math.random() * 14, z: H.z + (Math.random() - 0.5) * 16, vy: 0.3, life: 2.5, size: 0.12, color: '#9fd8ff', alpha: 0.7 })
    if (Math.random() < 0.06) sfx.bubble(0, 0.6)

    // Gates crossed this frame.
    for (const g of under.gates) {
      if (g.passed || prevY < g.y || y > g.y) continue
      g.passed = true
      const lx = mx
      if (Math.abs(lx - g.x) <= DV.gateSize / 2 + 0.35) {
        g.hit = true
        luck = Math.max(FISHING.luckFloor, Math.round((luck + g.value) * 100) / 100)
        hud.setDiveLuck(luck, true)
        hud.popGate(g.value)
        const good = g.value > 0
        if (good) {
          goodStreak++
          sfx.gateGood(goodStreak)
        } else {
          goodStreak = 0
          sfx.gateBad()
          shake = Math.max(shake, 0.25)
        }
        glowFx.burst({ x: H.x + g.x, y: g.y, z: H.z + g.z, count: 40, speed: 6, spread: 1, life: 0.8, size: 0.45, color: good ? '#5dff9a' : '#ff5a6e', bright: 1.6, jitter: DV.gateSize * 0.6 })
        sparks.burst({ x: H.x + g.x, y: g.y, z: H.z + g.z, count: 16, speed: 4, life: 0.7, size: 0.6, color: '#ffffff', bright: 1.6, jitter: DV.gateSize * 0.5 })
      }
    }

    hud.setDepth(depth, max)
    if (bottom && stateTime > 0.2) {
      if (!hitBottomAt) {
        hitBottomAt = time
        sfx.hook()
        shake = 0.6
        drops.burst({ x: H.x + mx, y: under.floorY + 0.3, z: H.z, count: 60, speed: 6, spread: 0.45, up: 1, gravity: 3, drag: 2, life: 1.4, size: 0.6, color: ['#cfe0ee', '#a9c4de'] })
        glowFx.burst({ x: H.x + mx, y: under.floorY + 0.5, z: H.z, count: 30, speed: 5, spread: 0.5, life: 0.9, size: 0.5, color: '#5fb4ff', bright: 1.8 })
      } else if (time - hitBottomAt > 0.7) {
        hitBottomAt = 0
        hookIt()
      }
    }
  }
  let hitBottomAt = 0
  let mouseSteer = 0

  function updateReel(dt) {
    const R = FISHING.reel
    surgeT += dt
    const surge = Math.max(0, Math.sin(surgeT * 2.3) * Math.sin(surgeT * 0.7 + 1)) * R.surge * (0.5 + reelRatio)
    const drift = R.baseDrift + R.driftPerRatio * reelRatio + surge
    if (stateTime > 0.35) reelP = Math.min(1, reelP + drift * dt)
    const danger = reelP > 0.78
    hud.setReel(reelP, danger)
    yank = Math.max(0, yank - dt * 6)
    strainT -= dt
    if (reelP > 0.65 && strainT <= 0) {
      strainT = 0.45
      sfx.reelStrain()
    }
    updateRope(0.06 + yank * 0.12 + (danger ? 0.05 : 0))
    if (Math.random() < 0.4) drops.emit({ x: H.x + (Math.random() - 0.5) * 1.2, y: H.y, z: H.z + (Math.random() - 0.5) * 1.2, vy: 1.5 + Math.random() * 2, life: 0.5, size: 0.16, color: '#eaf8ff', gravity: 12 })
    if (reelP <= 0) {
      hud.setReel(0, false)
      win()
    } else if (reelP >= 1) {
      hud.setReel(1, false)
      lose()
    }
  }

  function updateReveal(dt) {
    revealStart += dt
    const r = RARITIES[catchNow.rarity]
    if (revealModel) {
      const t = Math.min(1, revealStart / 0.9)
      const back = 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2) // ease-out-back
      revealModel.position.set(H.x, H.y - 1.5 + (1.5 + 2.3) * back, H.z)
      revealModel.position.y += Math.sin(revealStart * 2.2) * 0.12 * t
      revealModel.rotation.y += dt * (2.4 - t * 1.6)
      const s = 0.4 + 0.6 * Math.min(1, t * 1.4)
      revealModel.scale.setScalar(s)
      halo.position.set(H.x, revealModel.position.y + 1.1, H.z)
      halo.scale.setScalar(4.5 + Math.sin(revealStart * 4) * 0.4 + r.tier * 0.6)
      halo.material.opacity = 0.45 * Math.min(1, t * 2)
      beamMat.opacity = (0.35 + 0.1 * Math.sin(revealStart * 5)) * Math.min(1, revealStart * 3) * (0.6 + r.tier * 0.1)
      beam.rotation.y += dt
      if (Math.random() < 0.5 + r.tier * 0.1) {
        const a = Math.random() * Math.PI * 2
        sparks.emit({ x: H.x + Math.cos(a) * 1.4, y: revealModel.position.y + Math.random() * 2, z: H.z + Math.sin(a) * 1.4, vy: 1 + Math.random(), life: 0.9, size: 0.35 + Math.random() * 0.3, color: Math.random() < 0.5 ? r.color : '#ffffff', bright: 1.8 })
      }
    }
    if (revealStart > FISHING.revealTime) finishReveal()
  }

  // Character overlay pose per state.
  function updatePose(dt) {
    const anim = getAnimator()
    if (!anim) return
    let def = null
    switch (state) {
      case 'ready':
        def = POSES.hold
        break
      case 'charging':
        def = POSES.windup
        break
      case 'casting':
        def = stateTime < 0.35 ? POSES.throw : POSES.rod
        break
      case 'diving':
      case 'hooked':
        def = POSES.rod
        break
      case 'reeling':
        def = null
        break
      case 'reveal':
        def = revealStart > 0.5 ? POSES.cheer : POSES.reel
        break
      case 'lost':
        def = POSES.slump
        break
    }
    if (state === 'reeling') {
      poseTarget.applyDefinition(POSES.reel)
      const tmpPose = scratch
      tmpPose.applyDefinition(POSES.yank)
      poseTarget.lerpBetween(poseTarget, tmpPose, Math.min(1, yank))
      def = true
    } else if (def) poseTarget.applyDefinition(def)
    if (state === 'charging') poseTarget.add('ArmR1', Math.sin(time * 30) * 0.03 * chargeV)
    const want = def ? 1 : 0
    anim.overlayWeight += (want - anim.overlayWeight) * (1 - Math.exp(-10 * dt))
    const rate = state === 'casting' && stateTime < 0.35 ? 22 : state === 'reeling' ? 30 : 9
    anim.overlay.lerpBetween(anim.overlay, poseTarget, 1 - Math.exp(-rate * dt))
    // Magnet in hand while holding/charging, rod from the throw on.
    handMagnet.visible = (state === 'ready' || state === 'charging')
    rod.visible = ['casting', 'diving', 'hooked', 'reeling', 'reveal', 'lost'].includes(state) && !(state === 'casting' && stateTime < 0.2)
  }
  const scratch = new PoseBuffer()

  function onResize() {
    setParticleScale(window.innerHeight * renderer.getPixelRatio(), camera.fov)
  }
  window.addEventListener('resize', onResize)
  onResize()

  setState('free')
  return { update, applyCamera, onAvatar, hud, debug: { rod, rodTip, handMagnet, get hand() {
    return gear.hand
  } }, get state() {
    return state
  } }
}
