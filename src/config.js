// Every tunable constant lives here; the rest of src/ holds no theme values.

// --- Identity -------------------------------------------------------------
export const GAME_SLUG = 'cast-a-magnet' // slug registered on bloxity.io
export const GAME_TITLE = 'Cast a Magnet'

// Forces the Bloxity SDK and avatar CDN to be treated as unavailable (see .env.example).
export const DEV_MODE = import.meta.env.VITE_DEV_MODE === 'true'

// --- World (metres: +X east, +Z south, +Y up) -------------------------------
export const GROUND_Y = 0
// The lobby (docks.js): an octagonal plaza in a frozen sea with one dock on
// each of its edges. Distances are measured from the plaza centre along a
// dock's own axis (dock-local +Z points out to sea, +X to its right seen from the sea).
export const DOCKS = {
  count: 8,
  hubRadius: 22, // plaza apothem (centre to the middle of an edge)
  deckThickness: 0.8,
  pilingDepth: 3, // posts under the decks, down into the sea
  tile: 4, // m per deck texture tile (8 x 8 studs)
  snowRadius: 8, // snowy circle in the middle of the plaza
  walkWidth: 6, // gangway from the plaza to the dock (and the path down the dock)
  bodyStart: 31, // where the wide part of a dock begins
  length: 32, // length of the wide part
  width: 18,
  archZ: 28.6, // the wooden name arch on the gangway
  stands: { perSide: 4, first: 5, spacing: 6, offsetX: 5.6, radius: 1.85, pad: 4.4 },
  fence: { height: 1.5, postSpacing: 3, post: 0.32, rail: 0.14, rails: [0.72, 1.24] },
  iceArch: { radius: 4.9, legHeight: 1.6, blocks: 9, depth: 1.8 },
  fishingSpot: { w: 6, l: 4.6 },
  iceHole: { x: -3.5, beyond: 7, radius: 2.7 }, // x on the dock axis, m past the dock end
  upgrade: { x: 5.4, back: 2.6, yaw: -0.35, promptRange: 4.5 }, // the plot upgrade board (buys floors)
  // Extra floors stacked over the dock's stands, bought at the upgrade board ($ only, never
  // premium currency). Every floor repeats the ground's 2 x 4 stands; an outside staircase climbs
  // to it, flights alternating sides. z values are measured from bodyStart. Floors are kept
  // through rebirth; `rebirth` is how many rebirths a floor needs before it can be bought.
  floors: {
    height: 6.5, // m between floor surfaces
    thickness: 0.6,
    start: 2.2, // upper decks span bodyStart + start .. + end (behind the ice arch, short of the mat)
    end: 26,
    landings: [8, 20], // stair landing centres: between stands 1-2 (bottom) and 3-4 (top)
    landing: 2.6, // landing length along the dock
    stairWidth: 3.2, // the staircase strip outside the dock's side
    columns: [2.6, 14, 25.6], // support posts along each side
    fascia: 0.5, // accent band round each upper deck's edge
    upgrades: [
      { price: 2600, rebirth: 0 }, // floor 2
      { price: 45000, rebirth: 1 }, // floor 3
      { price: 840000, rebirth: 3 }, // floor 4
      { price: 33000000, rebirth: 6 }, // floor 5
    ],
  },
  openText: 'OPEN DOCK',
  // Treasure placed on a stand earns value / payback $/s (at least minPay), like the crew.
  display: { payback: 120, minPay: 0.2, height: 1.7, promptRange: 3.4 },
  // Name-board colour per dock; dock 0 (toward -Z) is the local player's.
  accents: ['#d8a877', '#f2c22e', '#e8434b', '#ff6fb5', '#a35cf0', '#3d8bf0', '#3fbf6a', '#25c3c9'],
  colors: {
    wood: '#c4895a',
    woodDark: '#9b7f6c', // tint for the pads under the stands
    post: '#4c3426',
    rail: '#eef3f7',
    standTop: '#ecd38a',
    standRim: '#d6b45f',
    standBand: '#1e2c56',
    archWood: '#5b3d2b',
    archTrim: '#7b5338',
    ice: '#86c9f0',
    iceLight: '#b4e2fa',
    snow: '#f3f8ff',
    mat: '#4fd6e2',
    holeRim: '#3fdcff',
    holeWater: '#1c5d98',
    floe: '#e4f3fb',
    flag: '#e5383b',
    pine: '#2f7d55',
    rock: '#8592a3',
  },
  islets: { count: 7, minR: 95, maxR: 140, seed: 31 }, // snowy islands out at sea
}
export const WATER = { level: -1.4, size: 1400, color: '#86d0ef' }
// On the player's own gangway (dock 0), just before the name arch, facing out to sea.
export const SPAWN = { x: 0, y: 0.05, z: -25 }
export const SPAWN_FACING = Math.PI // yaw the character faces on spawn (PI = toward -Z)

// --- Player modes (modes.js) -------------------------------------------------
// 'character' = third-person chase cam with the avatar on screen.
// 'player' = first-person, the camera is the player's eyes and the avatar is hidden.
export const MODES = ['character', 'player']
export const START_MODE = 'character'

// --- Physics (physics.js, player.js) ------------------------------------------
export const PHYSICS = {
  gravity: -22, // m/s^2 for dynamic bodies and the player
  fixedStep: 1 / 60, // s per physics tick; rendering interpolates between ticks
  maxSubSteps: 5, // a long frame never runs more ticks than this
  walkSpeed: 8, // m/s
  sprintSpeed: 14, // m/s with Shift held
  accel: 70, // m/s^2 toward the target velocity on the ground
  airAccel: 22, // m/s^2 steering while airborne
  decel: 60, // m/s^2 when no key is held
  turnSpeed: 12, // rad/s the body turns toward its heading
  jumpSpeed: 8.5, // m/s
  coyoteTime: 0.1, // s after leaving a ledge a jump still counts
  jumpBuffer: 0.12, // s a jump pressed before landing is remembered
  stepHeight: 0.45, // m autostep
  maxSlope: 50, // degrees the player can walk up
  snapToGround: 0.4, // m the controller stays glued to downward steps and slopes
  pushMass: 80, // kg the character weighs when shoving crates
  killY: -6, // sank this far: respawn
}
export const PLAYER_DIMS = { radius: 0.75, height: 1.8 } // capsule the character controller moves

// --- Look ------------------------------------------------------------------
export const RENDER = { exposure: 1.0 }
export const FOG = { near: 170, far: 650 }
// The two lighting moods lighting.js blends between (key N toggles).
export const TIME_OF_DAY = {
  transition: 2.5, // s to blend day <-> night
  day: {
    zenith: '#1576f0',
    horizon: '#a9e2ff',
    sunColor: '#fff4de',
    // Sun + hemi + env together keep the pale sand (#eed39c) near its own tan;
    // much more and ACES washes it (and the props) out to grey-white.
    sunIntensity: 2.4,
    sunElevation: 55, // degrees above the horizon
    sunAzimuth: 35, // degrees, 0 = from +Z
    hemiSky: '#e4f2ff',
    hemiGround: '#d8c39a',
    hemiIntensity: 0.8,
    envIntensity: 0.45,
    lampIntensity: 0,
    stars: 0,
    exposure: 0.95,
  },
  night: {
    zenith: '#050b22',
    horizon: '#24345e',
    sunColor: '#9fb4ff', // the moon
    sunIntensity: 0.55,
    sunElevation: 38,
    sunAzimuth: -60,
    hemiSky: '#3a4c80',
    hemiGround: '#1a1a22',
    hemiIntensity: 0.35,
    envIntensity: 0.25,
    lampIntensity: 30,
    stars: 1,
    exposure: 1.15,
  },
}
export const LIGHT = {
  shadowRange: 40, // half-width of the sun's shadow box around the player
  lampColor: '#ffb35c',
  lampDistance: 22,
}

// Default (fallback) character look, used only when player.glb cannot load.
export const CHARACTER_COLORS = { skin: '#f2c79a', suit: '#2f6fd0', hair: '#4a2f1c' }

export const MATERIAL_PBR = {
  PLAYER: { roughness: 0.7, metalness: 0 },
  GROUND: { roughness: 0.95, metalness: 0 },
}

// --- Graphics presets, picked by the Bloxity graphics_quality setting ----------
export const GRAPHICS_PRESETS = {
  Low: { shadows: false, shadowMap: 512, antialias: false, dpr: 1, bloom: false, particles: 0.35 },
  Medium: { shadows: true, shadowMap: 1024, antialias: false, dpr: 1.25, bloom: false, particles: 0.6 },
  High: { shadows: true, shadowMap: 2048, antialias: true, dpr: 2, bloom: true, particles: 1 },
  Ultra: { shadows: true, shadowMap: 4096, antialias: true, dpr: 2, bloom: true, particles: 1 },
}

// Bloom (postfx.js): only HDR-bright pixels (above threshold, linear, before
// tone mapping) glow: neon rails, waterfall, VIP gate, particles. Sunlit sand
// stays under the threshold.
export const BLOOM = { strength: 0.6, radius: 0.35, threshold: 2.0 }
// Neon materials (propkit.js): k = HDR colour multiplier with bloom on; with
// bloom off they are capped at plainMax so they stay coloured, not white.
export const NEON = { k: 3.5, plainMax: 1.2 }

// Phones and tablets default to a lighter preset when the portal sends no value,
// and any preset is capped there (a phone at DPR 3 renders 9x the pixels; bloom
// is a full-screen multi-pass blur, so it stays off on phones).
export const COARSE_POINTER = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
export const DEFAULT_GRAPHICS = COARSE_POINTER ? 'Medium' : 'High'
export const MOBILE_GRAPHICS_CAP = { dpr: 1.5, shadowMap: 1024, particles: 0.6 }

// The preset to render with on this device.
export function graphicsPreset(name) {
  const p = GRAPHICS_PRESETS[name] ?? GRAPHICS_PRESETS[DEFAULT_GRAPHICS]
  if (!COARSE_POINTER) return p
  const cap = MOBILE_GRAPHICS_CAP
  return { ...p, dpr: Math.min(p.dpr, cap.dpr), shadowMap: Math.min(p.shadowMap, cap.shadowMap), bloom: false, particles: Math.min(p.particles, cap.particles) }
}

// --- Touch controls (touch.js) --------------------------------------------------
export const TOUCH = {
  deadZone: 0.12, // fraction of the joystick radius that does nothing
  lookScale: 1.5, // touch drag pixels -> look, relative to a mouse pixel
  pinchPixelsPerNotch: 30, // finger spread change that equals one wheel notch
}

// --- Camera (camera.js) -------------------------------------------------------
export const CAMERA = {
  fov: 70,
  near: 0.1,
  far: 1200,
  startPitch: 0.14, // radians above the horizon (low chase cam)
  minPitch: -0.35,
  maxPitch: 1.25,
  firstPersonPitch: 1.45, // |pitch| limit looking up/down in player mode
  eyeHeight: 0.92, // eye height as a fraction of player height (player mode)
  distance: 12.4, // resting boom length, m
  minDistance: 2.5, // wheel in past this enters player mode
  maxDistance: 26,
  followLerp: 14, // 1/s: the one smoothing stage, on the point the camera follows
  targetHeight: 1.2, // look-at point as a fraction of player height
  lookSensitivity: 0.0026, // rad per pixel of mouse movement
  zoomStep: 0.9, // m per wheel notch
  zoomEase: 12, // 1/s the zoom glides to its target
  speedFov: 6, // degrees the FOV widens at sprint speed
  speedEase: 3, // 1/s the speed framing eases in and out
  clearEase: 6, // 1/s the boom eases back out once a wall stops blocking it
}

// --- Bloxity (bloxity.js, avatar/) -------------------------------------------------
// SDK setting keys this game listens for; registering a listener makes the control
// appear in the portal's settings menu.
export const SETTINGS = {
  graphics_quality: { def: DEFAULT_GRAPHICS, type: 'enum', values: ['Low', 'Medium', 'High', 'Ultra'] },
  camera_sensitivity: { def: '1', type: 'number', min: 0.1, max: 5 },
  show_fps: { def: 'false', type: 'bool' },
  master_volume: { def: '80', type: 'number', min: 0, max: 100 },
  background_transparency: { def: '0.9', type: 'number', min: 0.2, max: 1 },
}

// The base rig, measured from player.glb: origin at the feet, 6.4 units tall at bind pose.
export const RIG_HEIGHT = 6.4
// Bind-pose values of the rig nodes the SDK proportions drive.
export const RIG = { armOffsetX: 2, legOffsetX: 0.6, neckOffsetY: 0.6 }
// getProportions() ranges, straight from the SDK spec; clamped before they reach the scene graph.
export const PROPORTIONS = {
  height: { def: 1, min: 0.5, max: 1.6 },
  shoulderWidth: { def: 1, min: 0.5, max: 1.5 },
  armLength: { def: 1, min: 0.05, max: 3 },
  legOffsetX: { def: 1, min: -0.7, max: 5 },
  torsoScaleX: { def: 1, min: 0.3, max: 2 },
  neckHeight: { def: 1, min: 0.94, max: 1.2 },
  headScale: { def: 1, min: 0.3, max: 2.6 },
}

// Procedural animation (avatar/animator.js), ported from Clean Leaves for Loot.
// Rotations are radians in CHARACTER space: +X swings a limb backward, +Y yaws, +Z rolls.
const deg = (d) => (d * Math.PI) / 180
export const ANIM = {
  airborneDelay: 0.07, // s off the ground before the air pose (ignores a step down a ledge)
  // Walk -> run is one cycle at two depths; phase advances with distance travelled.
  locomotion: {
    minFrequency: 0.7,
    maxFrequency: 3.6,
    strideDistance: 3.8, // m per cycle
    idleSpeed: 0.6,
    walkSpeed: 2.5,
    runSpeed: 8,
    sprintSpeed: 13,
    hipSwing: { walk: deg(22), run: deg(42), sprint: deg(56) },
    kneeBend: { walk: deg(30), run: deg(58), sprint: deg(72) },
    armSwing: { walk: deg(18), run: deg(36), sprint: deg(52) },
    elbowBend: { walk: deg(14), run: deg(44), sprint: deg(70) },
    torsoTwist: { walk: deg(4), run: deg(7), sprint: deg(9) },
    torsoLean: { walk: deg(3), run: deg(10), sprint: deg(18) },
    headCounterTwist: { walk: deg(2), run: deg(4), sprint: deg(5) },
    torsoRoll: { walk: deg(2), run: deg(3), sprint: deg(3) },
    bob: { walk: 0.03, run: 0.07, sprint: 0.09 }, // m, on the avatar root
    bankAngle: deg(9),
    bankRate: 8,
  },
  idle: {
    breathFrequency: 0.35,
    breathAmount: deg(1.8),
    breathBob: 0.007,
    basePose: {
      ArmL1: { x: deg(-4), z: deg(8) },
      ArmL2: { x: deg(12) },
      ArmR1: { x: deg(-4), z: deg(-8) },
      ArmR2: { x: deg(12) },
      LegL1: { x: deg(-4) },
      LegR1: { x: deg(4) },
    },
  },
  airborne: {
    rise: {
      LegL1: { x: deg(-38) }, LegR1: { x: deg(8) }, LegL2: { x: deg(62) }, LegR2: { x: deg(40) },
      ArmL1: { x: deg(-40), z: deg(34) }, ArmR1: { x: deg(-30), z: deg(-34) },
      ArmL2: { x: deg(30) }, ArmR2: { x: deg(30) }, Spine1: { x: deg(6) },
    },
    fall: {
      LegL1: { x: deg(-14) }, LegR1: { x: deg(10) }, LegL2: { x: deg(22) }, LegR2: { x: deg(18) },
      ArmL1: { x: deg(-70), z: deg(40) }, ArmR1: { x: deg(-60), z: deg(-40) },
      ArmL2: { x: deg(20) }, ArmR2: { x: deg(20) }, Spine1: { x: deg(-4) },
    },
    velocityReference: 8, // m/s vertical speed that reads as fully rising / falling
  },
  landing: {
    duration: 0.16,
    pose: {
      LegL1: { x: deg(-34) }, LegR1: { x: deg(-34) }, LegL2: { x: deg(58) }, LegR2: { x: deg(58) },
      ArmL1: { x: deg(-18), z: deg(20) }, ArmR1: { x: deg(-18), z: deg(-20) }, Spine1: { x: deg(14) },
    },
    bobY: -0.2,
  },
  transitions: { toLocomotion: 0.14, toAirborne: 0.12, toLanding: 0.06 }, // s to blend a pose change
}

export const FONT_FAMILY = 'Fredoka'

export function clamp(n, min, max) {
  return n < min ? min : n > max ? max : n
}

// Coerce one raw SDK string against its SETTINGS entry.
export function coerceSetting(key, raw) {
  const spec = SETTINGS[key]
  if (!spec) return raw
  const value = raw === '' || raw == null ? spec.def : raw
  if (spec.type === 'bool') return value === 'true' || value === true
  if (spec.type === 'enum') return spec.values.includes(value) ? value : spec.def
  const n = Number(value)
  return clamp(Number.isFinite(n) ? n : Number(spec.def), spec.min, spec.max)
}

// --- Fishing: cast -> dive -> reel -> reveal (src/fishing/) ---------------------------------
export const FISHING = {
  spotMargin: 0.6, // m outside the FISHING SPOT mat that still counts as on it
  charge: { period: 1.15, min: 1, max: 2 }, // the meter ping-pongs; luck multiplier = min..max
  castTime: 0.85, // s the magnet flies from the hand to the ice hole
  castArc: 6, // m above the straight line at the top of the throw
  dive: {
    top: -14, // y of depth 0 under the hole (well below the sea, so the camera never pokes out)
    startSpeed: 3, // m/s
    speed: 5.4, // m/s cruising
    accel: 5,
    steerSpeed: 11, // m/s sideways at full stick
    halfWidth: 7, // m the magnet can steer either side of the shaft
    firstGate: 4.5, // m of depth to the first row of gates
    gateEvery: 4.4, // m between rows
    gateSize: 4.2, // m square
    good: [0.05, 0.4], // +luck range on green gates
    bad: [0.05, 0.4], // -luck range on red gates
    radius: 19, // m, the shaft's walls
  },
  // The player's magnet (a future shop sells stronger ones for money).
  magnet: { name: 'Starter Magnet', strength: 25, maxDepth: 40 },
  luckFloor: 0.25, // red gates never push luck under this
  reel: {
    start: 0.5, // 0 = Treasure, 1 = Lost
    tap: 0.085, // pushed toward Treasure per tap
    baseDrift: 0.13, // per s toward Lost
    driftPerRatio: 0.5, // extra drift per (weight / magnet strength)
    surge: 0.12, // random tugs
  },
  // weight / magnet strength -> difficulty label
  difficulty: [
    { below: 0.15, label: 'EASY', color: '#7dff5a' },
    { below: 0.4, label: 'MEDIUM', color: '#ffd23a' },
    { below: 0.75, label: 'HARD', color: '#ff8a2a' },
    { below: Infinity, label: 'INSANE', color: '#ff3b5c' },
  ],
  revealTime: 3.6, // s the catch card stays (click skips)
  weather: { cycle: 600, storm: 300, frozenBonus: 0.05 }, // s; snowstorm for the first `storm` s of each cycle
  catchOfHourPlayers: 3,
  // Bad-luck protection (fishing.js, counters in save.js prog().pity):
  pity: {
    firstMinTier: 1, // the very first catch is Uncommon or better
    rareWithin: 15, // until the first Rare, the 15th cast without one is a Rare
    legendaryTier: 4, // after legendaryTimes x the expected casts at your luck without a
    legendaryTimes: 3, //   Legendary or better, the next catch is a Legendary
  },
}

// --- Magnet shop (src/shop/, src/economy.js) ------------------------------------------
// The MAGNETS stall in the snowy circle in the middle of the plaza. Each magnet:
// luck (multiplier on the catch roll), strength (kg; the reel's difficulty is
// weight / strength), price ($, money only) and the rebirths it needs. The first
// one is free and owned from the start. Look: body / tip colours, an optional
// glow and a shape ('u' horseshoe, 'block' square U, 'spiky', 'orbit', 'crystal').
const MAGNET_TABLE = [
  // [id, name, luck, strength kg, price $, rebirths, body, tip, glow, shape]
  ['rusty', 'Rusty Magnet', 1, 25, 0, 0, '#b4532a', '#d9a16b', null, 'u'],
  ['iron', 'Iron Magnet', 1.5, 60, 75, 0, '#5d5a58', '#d4d8dc', null, 'u'],
  ['steel', 'Steel Magnet', 1.7, 120, 160, 0, '#2f6fe0', '#eef2f6', null, 'block'],
  ['neodymium', 'Neodymium Magnet', 2, 190, 360, 0, '#8b939c', '#f2f5f8', null, 'block'],
  ['copper_coil', 'Copper Coil Magnet', 2.3, 290, 800, 0, '#c8742f', '#f4c27a', null, 'u'],
  ['cobalt', 'Cobalt Magnet', 2.6, 450, 1800, 0, '#1f3fae', '#9fc0ff', null, 'u'],
  ['frostbite', 'Frostbite Magnet', 3, 690, 3900, 0, '#7cc8f2', '#ffffff', '#9fe6ff', 'crystal'],
  ['anchor', 'Anchor Magnet', 3.4, 1100, 8500, 0, '#2c3848', '#c9a14a', null, 'block'],
  ['coral', 'Coral Magnet', 3.9, 1700, 19000, 0, '#ff6f61', '#ffd1c4', null, 'u'],
  ['thunder', 'Thunder Magnet', 4.4, 2600, 41000, 0, '#f2c81d', '#3b3b46', '#fff27a', 'spiky'],
  ['glacier', 'Glacier Magnet', 5.1, 4000, 91000, 0, '#5fb7e8', '#e6f7ff', '#8fe3ff', 'crystal'],
  ['magma', 'Magma Magnet', 5.8, 6200, 200000, 0, '#3a1b14', '#ff6a1a', '#ff7a2a', 'spiky'],
  ['emerald', 'Emerald Magnet', 6.7, 9600, 440000, 0, '#1fa860', '#b8ffd8', '#5dff9e', 'crystal'],
  ['trench', 'Trench Magnet', 7.7, 15000, 960000, 1, '#1c5e66', '#ff8a2a', null, 'block'],
  ['sapphire', 'Sapphire Magnet', 8.8, 23000, 2.5e6, 1, '#1d4fd8', '#cfe0ff', '#5d8bff', 'crystal'],
  ['ruby', 'Ruby Magnet', 10, 36000, 6.5e6, 2, '#c8102e', '#ffd0d8', '#ff4060', 'crystal'],
  ['golden', 'Golden Magnet', 11.5, 55000, 1.7e7, 2, '#f2b01e', '#fff1b8', '#ffd84a', 'u'],
  ['plasma', 'Plasma Magnet', 13, 86000, 4.4e7, 3, '#7a2cff', '#ff5df2', '#e25dff', 'orbit'],
  ['aurora', 'Aurora Magnet', 15, 130000, 1.1e8, 3, '#25c9a0', '#b48cff', '#5dffd4', 'orbit'],
  ['nebula', 'Nebula Magnet', 17.5, 210000, 3e8, 4, '#3a2a8c', '#ff8ad8', '#c47bff', 'orbit'],
  ['eclipse', 'Eclipse Magnet', 20, 320000, 7.7e8, 5, '#14141c', '#ffb02e', '#ffb02e', 'orbit'],
  ['cataclysm', 'Cataclysm Magnet', 22.5, 500000, 2e9, 6, '#2a2420', '#f29a1d', '#ffb340', 'spiky'],
  ['singularity', 'Singularity Magnet', 26, 770000, 5.2e9, 7, '#4a3f6e', '#c9b8ff', '#a98bff', 'orbit'],
  ['voidborn', 'Voidborn Magnet', 30, 1200000, 1.4e10, 7, '#3a1a5c', '#b04dff', '#c25dff', 'spiky'],
  ['genesis', 'Genesis Magnet', 34, 1800000, 3.5e10, 8, '#e8b923', '#3fbf6a', '#9dff6a', 'u'],
  ['primordial', 'Primordial Magnet', 39, 2900000, 9.2e10, 8, '#6b4a2a', '#9dff6a', '#9dff6a', 'spiky'],
  ['celestial', 'Celestial Magnet', 45, 4400000, 2.4e11, 9, '#f4f0ff', '#ffd84a', '#fff1a8', 'orbit'],
  ['quasar', 'Quasar Magnet', 51, 6900000, 6.2e11, 9, '#0f1a4a', '#5dd8ff', '#5dd8ff', 'orbit'],
  ['leviathan', 'Leviathan Magnet', 59, 11000000, 1.6e12, 10, '#0e4a5c', '#5dffe0', '#3fffd0', 'spiky'],
  ['kraken', 'Kraken Magnet', 67, 17000000, 4.2e12, 10, '#7a1f5c', '#ff8ad8', '#ff5db0', 'spiky'],
  ['titan', 'Titan Magnet', 77, 26000000, 1.1e13, 11, '#4a4f58', '#ffcb3a', '#ffcb3a', 'block'],
  ['infinity', 'Infinity Magnet', 88, 40000000, 2.8e13, 11, '#ffffff', '#ff5d93', '#ff9de0', 'orbit'],
  ['blizzard', 'Blizzard Magnet', 100, 62000000, 7.4e13, 11, '#bfe6ff', '#ffffff', '#cff4ff', 'crystal'],
  ['permafrost', 'Permafrost Magnet', 115, 95000000, 1.9e14, 12, '#2a6aa8', '#dff4ff', '#8fe3ff', 'crystal'],
  ['yeti', 'Yeti Magnet', 135, 150000000, 5e14, 12, '#e9f1f7', '#6fa8d8', null, 'spiky'],
  ['avalanche', 'Avalanche Magnet', 150, 230000000, 1.3e15, 12, '#34445a', '#2fd8e8', '#3ff0ff', 'spiky'],
  ['winterforged', 'Winterforged Magnet', 175, 360000000, 3.4e15, 13, '#24406e', '#9fe6ff', '#6fd8ff', 'block'],
  ['north_pole', 'North Pole Magnet', 200, 550000000, 8.8e15, 13, '#e5383b', '#ffffff', '#ffd84a', 'u'],
]
export const MAGNETS = {
  list: MAGNET_TABLE.map(([id, name, luck, strength, price, rebirth, body, tip, glow, shape], i) => ({
    id, name, index: i + 1, luck, strength, price, rebirth, maxDepth: 40, look: { body, tip, glow, shape },
  })),
  byId: {},
  // The stall stands on the plaza's rim in the corner between dock 0 (the player's, -Z) and
  // dock 1, its back to the sea and its counter facing the pine (shop/magnetStall.js).
  stall: {
    corner: Math.PI + Math.PI / 8, // plaza angle (dock i axis = PI + i * PI / 4; corners halfway)
    radius: 19.8, // m from the plaza centre to the stall's middle
    width: 7.2, depth: 4.4,
    promptRange: 5.5, // m from the counter's front where "View Magnets" shows
    colors: { roof: '#2f6fe0', roofEdge: '#1d4fb0', wood: '#8a5a36', woodDark: '#5b3a22', counter: '#f2f6fb', sign: '#2b5fe0', stripe: '#ffffff' },
  },
  previewSpin: 0.9, // rad/s the shop's 3D preview turns
}
for (const m of MAGNETS.list) MAGNETS.byId[m.id] = m
{
  const st = MAGNETS.stall
  st.x = Math.sin(st.corner) * st.radius
  st.z = Math.cos(st.corner) * st.radius
  st.yaw = st.corner + Math.PI // front (+Z local) toward the plaza centre
}

// --- Sell shop (src/shop/sellShop.js, src/market.js) --------------------------------------
// The SELL stall mirrors the Magnet stall across the player's gangway (the corner between dock 7
// and dock 0). A sale pays the treasure's value times the market multiplier, which changes every
// `period` s (the server decides it: keep `market` and `bagMax` in step with its src/constants.ts).
export const SELL = {
  stall: {
    corner: Math.PI - Math.PI / 8,
    radius: 19.8,
    width: 6.4, depth: 4.2,
    promptRange: 5.5, // m from the counter's front where "Sell Treasure" shows
    colors: { stripe: '#2fae4e', stripeAlt: '#f6f9f4', wood: '#8a5a36', woodDark: '#5b3a22' },
  },
  market: { period: 30, min: 0.5, max: 1.5, dip: 0.85, boom: 1.15 }, // under `dip` / over `boom`
  bagMax: 500, // most treasure the bag holds
}
{
  const st = SELL.stall
  st.x = Math.sin(st.corner) * st.radius
  st.z = Math.cos(st.corner) * st.radius
  st.yaw = st.corner + Math.PI // front (+Z local) toward the plaza centre
}

// --- Game server (net.js; backend ../Cast-a-magnet-backend) ------------------------------
// A configured URL wins; otherwise a Bloxity page resolves its server through the SDK, and a
// local dev build tries the local backend (npm start, port 2567).
const SERVER_URL_DEV = import.meta.env.VITE_SERVER_URL_DEV || (import.meta.env.DEV ? 'ws://localhost:2567' : '')
const SERVER_URL_MAIN = import.meta.env.VITE_SERVER_URL_MAIN || ''
export const SERVER_URL = import.meta.env.MODE === 'production' ? SERVER_URL_MAIN : SERVER_URL_DEV
export const NET = {
  saveDebounce: 1.5, // s of quiet after a change before saving
  saveMaxWait: 8, // s: a steady stream of changes still saves this often
  retry: 10, // s between connection attempts while the server is unreachable
  roomSize: 8, // the backend's ROOM_MAX_CLIENTS, one dock each (party play)
  poseHz: 12, // how often this player's position is sent
  remoteLerp: 12, // how fast other players ease to their latest position
  maxRemotes: 20, // nearest other players drawn
  remoteRange: 140, // m: further ones are hidden
}

// Leaderboards: Boxity's (declared by bloxity.js, scores reported by the server, backend
// src/platform.ts BOARDS) and the same three standing in the plaza (leaderboards.js; backend
// src/leaderboard.ts).
export const LEADERBOARDS = [
  { id: 'money', label: 'Richest', format: 'compact', mode: 'best' },
  { id: 'rebirths', label: 'Rebirths', format: 'number', mode: 'best' },
  { id: 'discoveries', label: 'Discoveries', format: 'number', mode: 'best' },
]

// The rewarded ad offered on the WELCOME BACK window: watch it to get the offline earnings again.
export const AD_REWARD = { placement: 'offline-double' }

// --- Plaza stalls (shop/stalls.js) -------------------------------------------------------
// The other corners of the plaza (corner k = PI + PI/8 + k * PI/4; k 0 is the Magnet stall, k 7
// the Sell stall). Each stall's back is to the sea, its front faces the pine.
const stallAt = (k, radius = 19.4) => {
  const corner = Math.PI + Math.PI / 8 + (k * Math.PI) / 4
  return { x: Math.sin(corner) * radius, z: Math.cos(corner) * radius, yaw: corner + Math.PI }
}
export const STALLS = {
  eggs: stallAt(1),
  crew: stallAt(2),
  fuse: stallAt(3, 19),
  merchant: stallAt(5),
  upgrades: stallAt(6),
  promptRange: 4.6, // m from a stall's front where its prompt shows
}

// The plaza's own leaderboards (leaderboards.js), side by side in the one corner without a stall.
export const PLAZA_BOARDS = {
  ...stallAt(4, 19.2),
  width: 2.8, height: 3.9, gap: 0.35,
  lift: 1.1, // m from the ground to a board's lower edge
  wood: '#8a5a36', woodDark: '#5b3a22',
  accents: { money: '#2fae4e', rebirths: '#e2493f', discoveries: '#2f6fe0' },
}

// --- Eggs (pets) and chests (crew): shop/showroom.js, progression.js ------------------------
// Both are bought with money only. Every opening rolls a rarity (odds in %, per egg / chest),
// then a variant. Results are Pets (equipped ones add Luck) or Crew (equipped ones stand on your
// dock and earn money).
export const SUMMON_RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary']
export const VARIANTS = [
  { id: 'normal', label: '', chance: 0, mult: 1, color: null },
  { id: 'shiny', label: 'Shiny', chance: 0.02, mult: 2, color: '#ffe566' },
  { id: 'radiant', label: 'Radiant', chance: 0.002, mult: 4, color: '#ff8af0' },
]
// Fusing 3 of the same (same kind, variant and size) gives one of the next size.
export const SIZES = [
  { label: '', mult: 1, scale: 1 },
  { label: 'Big', mult: 2.2, scale: 1.25 },
  { label: 'Huge', mult: 5, scale: 1.5 },
  { label: 'Giant', mult: 11, scale: 1.75 },
  { label: 'Titanic', mult: 25, scale: 2 },
]
export const SUMMON = {
  storage: 300, // most pets (and most crew) owned
  petSlots: 3, // pets following you at once
  crewSlots: 4, // crew on your dock's stands at once
  fuseCount: 3,
  triple: 3.3, // the x3 button costs this many times one opening
  autoPrice: 65000, // one-time AUTO unlock ($)
  sellBack: [0.12, 0.22, 0.45, 0.9, 3], // refund per rarity, x the egg / chest price
  autoSell: ['OFF', 'COMMON', 'UNCOMMON', 'RARE'], // levels: sells that rarity and below
  petLuck: [0.01, 0.02, 0.04, 0.08, 0.2], // raw +luck per rarity, x petTier^egg (x variant, x size)
  petTier: 1.3,
  // The pets' raw +luck is softened so pets top out at x(1 + petLuckCap): progress.petLuck().
  petLuckCap: 3,
  crewPay: [1, 2, 4.5, 11, 40], // $/s per rarity, x chest price / payback
  crewPayback: 600, // s for chest 0; every next chest takes crewPaybackGrowth times longer to pay back
  crewPaybackGrowth: 1.5,
}

// [id, name, price $, odds %, sign bg, sign text, roof, trim, wood, wall, shell, stripe, pets]
// pet: [name, form ('beast' | 'bird' | 'fish' | 'blob'), ears ('none' | 'round' | 'pointy' | 'long' | 'horn'), body, accent]
const EGG_TABLE = [
  ['beach', 'Beach Egg', 250, [44, 31, 17.4, 7, 0.6], '#ffb98a', '#ffffff', '#ffe27a', '#ffffff', '#c4895a', '#2fe0f0', '#27d3ee', '#ffffff',
    [['Sand Crab', 'blob', 'horn', '#ff7a52', '#ffd9a8'], ['Duckling', 'bird', 'none', '#ffd83a', '#ff8a2a'], ['Beach Fox', 'beast', 'pointy', '#ff9a3c', '#fff1da'], ['Sun Turtle', 'beast', 'none', '#6fcf5a', '#ffd23a'], ['Golden Gull', 'bird', 'none', '#ffc93a', '#ffffff']]],
  ['coral', 'Coral Egg', 1900, [40, 31, 21.4, 7, 0.6], '#2fe8f0', '#ffffff', '#ff9fc4', '#ffffff', '#c4895a', '#ffd3b0', '#ff8f8f', '#ffe066',
    [['Clownfish', 'fish', 'none', '#ff8a1f', '#ffffff'], ['Sea Urchin', 'blob', 'horn', '#7a3fa0', '#d89aff'], ['Seahorse', 'fish', 'horn', '#ffb02e', '#fff1a8'], ['Reef Turtle', 'beast', 'none', '#2fb59a', '#ff7aa8'], ['Coral Dragon', 'beast', 'horn', '#ff5d7a', '#ffd1c4']]],
  ['storm', 'Storm Egg', 15000, [43, 30, 19.4, 7, 0.6], '#ffee55', '#ffffff', '#3b63e8', '#ffe34a', '#4a5570', '#3d62d8', '#33405c', '#ffe34a',
    [['Puffle Cloud', 'blob', 'none', '#dfe8f5', '#9fb4d8'], ['Rain Frog', 'beast', 'round', '#4a9ee0', '#bfe6ff'], ['Spark Bat', 'bird', 'pointy', '#4a3f6e', '#ffe34a'], ['Thunder Wolf', 'beast', 'pointy', '#5a6a9a', '#ffe34a'], ['Storm Griffin', 'bird', 'horn', '#2f4fc8', '#ffe34a']]],
  ['glacier', 'Glacier Egg', 120000, [42, 29, 21.1, 7.2, 0.7], '#49b6ff', '#ffffff', '#bfeaff', '#ffffff', '#a8c4dc', '#f0faff', '#9fdcff', '#ffffff',
    [['Snow Bunny', 'beast', 'long', '#f4f9ff', '#ffb6d0'], ['Penguin', 'bird', 'none', '#2c3446', '#ffffff'], ['Ice Seal', 'fish', 'round', '#bcd8ee', '#ffffff'], ['Frost Bear', 'beast', 'round', '#e8f4ff', '#6fbfee'], ['Ice Phoenix', 'bird', 'horn', '#5fd0ff', '#ffffff']]],
  ['lava', 'Lava Egg', 960000, [43, 29, 20.2, 7.1, 0.7], '#ff6a2a', '#ffffff', '#3a2420', '#ff8a2a', '#5b2c1c', '#5a2a1e', '#2a1a18', '#ff7a1a',
    [['Ember Slime', 'blob', 'none', '#ff7a2a', '#ffd23a'], ['Magma Newt', 'beast', 'none', '#c8321e', '#ffb02e'], ['Cinder Hound', 'beast', 'pointy', '#3a2a28', '#ff6a1a'], ['Lava Golem', 'beast', 'horn', '#4a3028', '#ff8a2a'], ['Volcano Drake', 'bird', 'horn', '#e5383b', '#ffcb3a']]],
  ['jungle', 'Jungle Egg', 12000000, [42, 30, 20.3, 7, 0.7], '#3fbf5a', '#ffffff', '#2f8a46', '#c9f06a', '#7a5230', '#9ad06a', '#3fbf5a', '#ffe066',
    [['Leaf Frog', 'blob', 'round', '#5fd04a', '#d8ff9a'], ['Parrot', 'bird', 'none', '#e5383b', '#2f8cff'], ['Monkey', 'beast', 'round', '#8a5a36', '#ffd9a8'], ['Tiger Cub', 'beast', 'round', '#ff9a2a', '#2a1a10'], ['Jade Serpent', 'fish', 'horn', '#1fa860', '#b8ffd8']]],
  ['pirate', 'Pirate Egg', 150000000, [43, 29, 20.4, 7, 0.6], '#2c3446', '#ffd23a', '#222838', '#ffd23a', '#4a2c1c', '#3a2418', '#7a2a24', '#ffd23a',
    [['Deck Rat', 'beast', 'round', '#8a8f9a', '#ffb6c0'], ['Powder Crab', 'blob', 'horn', '#a8281e', '#2c2c34'], ['Pirate Parrot', 'bird', 'none', '#2fb45a', '#e5383b'], ['Bone Shark', 'fish', 'none', '#e8e4d4', '#2c3446'], ['Kraken Pup', 'blob', 'horn', '#7a2f9a', '#ffd23a']]],
  ['abyss', 'Abyss Egg', 2000000000, [43, 28, 20.6, 7.7, 0.7], '#1d3a7a', '#7ff0ff', '#14264a', '#3fe0ff', '#1e2c48', '#1b2f58', '#14264a', '#3fe0ff',
    [['Glow Shrimp', 'fish', 'horn', '#ff8ad8', '#7ff0ff'], ['Lantern Fish', 'fish', 'horn', '#2a3a6a', '#ffe566'], ['Jelly', 'blob', 'none', '#9a7bff', '#d8c8ff'], ['Deep Ray', 'bird', 'none', '#24406e', '#3fe0ff'], ['Abyss Leviathan', 'fish', 'horn', '#0e4a5c', '#5dffe0']]],
  ['crystal', 'Crystal Egg', 25000000000, [42, 29, 20.9, 7.4, 0.7], '#c47bff', '#ffffff', '#8a4fe0', '#f0d8ff', '#6a548a', '#e0c8ff', '#a35cf0', '#ffffff',
    [['Gem Mouse', 'beast', 'round', '#d8b8ff', '#ff8ad8'], ['Prism Owl', 'bird', 'pointy', '#8fb8ff', '#f0d8ff'], ['Quartz Cat', 'beast', 'pointy', '#f4e8ff', '#a35cf0'], ['Amethyst Stag', 'beast', 'horn', '#a35cf0', '#ffffff'], ['Diamond Dragon', 'bird', 'horn', '#9ff0ff', '#ffffff']]],
  ['aurora', 'Aurora Egg', 310000000000, [42, 29, 20.9, 7.4, 0.7], '#25c9a0', '#ffffff', '#1c7a74', '#9dffd8', '#2c4a5a', '#b0f4e0', '#25c9a0', '#b48cff',
    [['Wisp', 'blob', 'none', '#9dffd8', '#b48cff'], ['Sky Hare', 'beast', 'long', '#b48cff', '#9dffd8'], ['Polar Fox', 'beast', 'pointy', '#e8fff8', '#25c9a0'], ['Halo Owl', 'bird', 'round', '#5dd8c0', '#ffe566'], ['Aurora Stag', 'beast', 'horn', '#25c9a0', '#ff8ad8']]],
  ['galaxy', 'Galaxy Egg', 3800000000000, [43, 28, 20.6, 7.7, 0.7], '#3a2a8c', '#ff9ae0', '#241a5c', '#ff8ad8', '#2a2448', '#3a2a8c', '#241a5c', '#ff8ad8',
    [['Star Blob', 'blob', 'horn', '#ffe566', '#ff8ad8'], ['Moon Cat', 'beast', 'pointy', '#4a3f9a', '#ffe566'], ['Comet Bird', 'bird', 'none', '#5dd8ff', '#ff8ad8'], ['Nebula Whale', 'fish', 'none', '#6a3fc8', '#ff9ae0'], ['Cosmic Dragon', 'bird', 'horn', '#1c1448', '#ff5df2']]],
  ['festive', 'Festive Egg', 47000000000000, [42, 29, 21.1, 7.2, 0.7], '#e5383b', '#ffffff', '#e5383b', '#ffffff', '#7a4a30', '#2f8a4e', '#e5383b', '#ffffff',
    [['Snowball', 'blob', 'none', '#ffffff', '#e5383b'], ['Gingerbread Pup', 'beast', 'round', '#b87333', '#ffffff'], ['Elf Cat', 'beast', 'pointy', '#2fae4e', '#e5383b'], ['Reindeer', 'beast', 'horn', '#9a6a3c', '#e5383b'], ['Santa Yeti', 'beast', 'horn', '#f4f9ff', '#e5383b']]],
]

// [id, name, price $, odds %, sign bg, sign text, roof, trim, wood, wall, chest body, bands, emblem, crew]
// crew: [name, hat ('bandana' | 'cap' | 'straw' | 'tricorn' | 'helmet' | 'hood' | 'crown'), shirt, hat colour]
const CHEST_TABLE = [
  ['driftwood', 'Driftwood Chest', 510, [44, 31, 17.3, 7.1, 0.6], '#2fb8c8', '#ffffff', '#a8ece4', '#ffffff', '#a8764a', '#d8b184', '#f2e2c0', '#35b8d8', 'star',
    [['Deckhand', 'bandana', '#4aa0d8', '#e5383b'], ['Net Mender', 'straw', '#7ab86a', '#e8c46a'], ['Rower', 'cap', '#e8944a', '#2f6fe0'], ['Old Angler', 'straw', '#5a7a9a', '#c9a24a'], ['Raft Captain', 'tricorn', '#2b5fe0', '#3a2a20']]],
  ['harbor', 'Harbor Chest', 6700, [41, 33, 18.4, 7, 0.6], '#f0483c', '#ffffff', '#2f8cff', '#ffffff', '#6a6058', '#b8ab98', '#2f7ef0', '#ffd23a', 'anchor',
    [['Dock Boy', 'cap', '#ffffff', '#2f6fe0'], ['Sailor', 'cap', '#2f6fe0', '#ffffff'], ['Harbor Guard', 'helmet', '#c8392e', '#ffd23a'], ['Lighthouse Keeper', 'hood', '#e5383b', '#f4f6fa'], ['Harbor Master', 'tricorn', '#1d3a7a', '#1d2a4a']]],
  ['pirate', 'Pirate Chest', 65000, [42, 30, 20.4, 7, 0.6], '#232c48', '#ffffff', '#2a3350', '#ffd23a', '#4a2c1c', '#6a4028', '#8a4a24', '#ffc531', 'skull',
    [['Swabbie', 'bandana', '#8a8f9a', '#4a4f58'], ['Cannoneer', 'bandana', '#3a3f47', '#e5383b'], ['Lookout', 'bandana', '#c8392e', '#232c48'], ['First Mate', 'tricorn', '#5a2a20', '#2a1a14'], ['Pirate King', 'crown', '#8a1f2c', '#ffcb3a']]],
  ['salvage', 'Salvage Chest', 690000, [42, 29, 21.1, 7.2, 0.7], '#343c52', '#ffffff', '#ffe34a', '#2c3446', '#4a5266', '#6a7388', '#b8c2cc', '#ffd23a', 'magnet',
    [['Scrapper', 'cap', '#e8944a', '#3a3f47'], ['Welder', 'helmet', '#5a6570', '#2c3446'], ['Crane Operator', 'helmet', '#ffd23a', '#ffd23a'], ['Diver Engineer', 'helmet', '#2f7ef0', '#d9a441'], ['Salvage Boss', 'helmet', '#2c3446', '#ff8a2a']]],
  ['phantom', 'Phantom Chest', 10000000, [43, 29, 20.2, 7.1, 0.7], '#2c5a60', '#e8fff8', '#3f8a90', '#c8fff0', '#26384a', '#3a5466', '#7ab8b8', '#2c5a60', 'skull',
    [['Wisp Sailor', 'bandana', '#7ac8c0', '#c8fff0'], ['Ghost Rower', 'hood', '#5a9a9a', '#3a6a70'], ['Drowned Gunner', 'bandana', '#3a6a70', '#9dffd8'], ['Spectre Mate', 'tricorn', '#26485a', '#9dffd8'], ['Phantom Captain', 'tricorn', '#14323a', '#5dffd4']]],
  ['deepdive', 'Deep Dive Chest', 280000000, [43, 28, 20.6, 7.7, 0.7], '#1668b0', '#ffffff', '#ffe34a', '#1d4f8a', '#1e3a5c', '#2a5a8a', '#2f6fd8', '#ffd23a', 'porthole',
    [['Snorkeler', 'cap', '#2fc8e8', '#ffd23a'], ['Frogman', 'hood', '#1c2c3a', '#2fc8e8'], ['Sub Pilot', 'cap', '#ffd23a', '#2f6fe0'], ['Hard-hat Diver', 'helmet', '#8a6a3a', '#d9a441'], ['Abyss Explorer', 'helmet', '#14264a', '#3fe0ff']]],
  ['admiral', "Admiral's Chest", 4800000000, [42, 29, 20.9, 7.4, 0.7], '#1d4fd8', '#ffd23a', '#2060e8', '#ffd23a', '#26406e', '#2a55b0', '#1d3fae', '#ffc531', 'anchor',
    [['Cadet', 'cap', '#2f6fe0', '#ffffff'], ['Gunnery Officer', 'cap', '#1d3a7a', '#ffd23a'], ['Navigator', 'cap', '#ffffff', '#1d3a7a'], ['Commodore', 'tricorn', '#1d3fae', '#1d2a4a'], ['Grand Admiral', 'tricorn', '#f4f6fa', '#ffcb3a']]],
  ['kraken', 'Kraken Chest', 94000000000, [43, 28, 20.6, 7.7, 0.7], '#6a1f5c', '#ffb0e0', '#7a2f7a', '#ff8ad8', '#3a1c40', '#5a2c58', '#7a1f5c', '#ff8ad8', 'skull',
    [['Ink Scout', 'hood', '#5a2c58', '#7a1f5c'], ['Tentacle Tamer', 'bandana', '#9a2f7a', '#ff8ad8'], ['Reef Witch', 'hood', '#3a1a5c', '#b04dff'], ['Kraken Hunter', 'helmet', '#4a1f4a', '#ff5db0'], ['Kraken Lord', 'crown', '#2a0f3a', '#ff8ad8']]],
  ['frost', 'Frostbite Chest', 1600000000000, [42, 29, 21.1, 7.2, 0.7], '#5fb7e8', '#ffffff', '#cfefff', '#ffffff', '#6a8aa8', '#a8c8e0', '#7cc8f2', '#ffffff', 'star',
    [['Ice Picker', 'hood', '#7cc8f2', '#ffffff'], ['Husky Musher', 'hood', '#c8742f', '#f4f9ff'], ['Igloo Mason', 'cap', '#e6f7ff', '#5fb7e8'], ['Glacier Ranger', 'hood', '#2a6aa8', '#dff4ff'], ['Frost Queen', 'crown', '#bfe6ff', '#8fe3ff']]],
  ['volcano', 'Volcano Chest', 32000000000000, [43, 28, 20.6, 7.7, 0.7], '#c8321e', '#ffd23a', '#3a1b14', '#ff6a1a', '#2a1814', '#4a2820', '#5a1f14', '#ff7a1a', 'star',
    [['Ash Sweeper', 'bandana', '#5a504a', '#ff7a1a'], ['Smith', 'cap', '#8a4a24', '#3a1b14'], ['Lava Diver', 'helmet', '#c8321e', '#ffb02e'], ['Forge Master', 'helmet', '#3a1b14', '#ff6a1a'], ['Magma Titan', 'crown', '#7a1a10', '#ffb340']]],
  ['celestial', 'Celestial Chest', 570000000000000, [42, 29, 20.9, 7.4, 0.7], '#f2d06a', '#ffffff', '#f4f0ff', '#ffd84a', '#8a7ac0', '#c8bce8', '#f4f0ff', '#ffd84a', 'star',
    [['Star Page', 'cap', '#c8bce8', '#ffd84a'], ['Moon Fisher', 'straw', '#8a7ac0', '#fff1a8'], ['Comet Rider', 'helmet', '#5dd8ff', '#ffffff'], ['Sun Herald', 'hood', '#ffd84a', '#fff1a8'], ['Celestial King', 'crown', '#ffffff', '#ffd84a']]],
]

const summonList = (table, kind) =>
  table.map((row, index) => {
    const [id, name, price, odds, sign, signText, roof, trim, wood, wall, a, b, c] = row // a, b, c: egg shell + stripe, or chest body, bands, emblem
    const units = row[row.length - 1].map((u, r) => {
      const base = { id: `${id}_${r}`, name: u[0], rarity: SUMMON_RARITIES[r], r, source: index }
      return kind === 'egg'
        ? { ...base, form: u[1], ears: u[2], body: u[3], accent: u[4], luck: SUMMON.petLuck[r] * SUMMON.petTier ** index }
        : { ...base, hat: u[1], shirt: u[2], hatColor: u[3], pay: (price / (SUMMON.crewPayback * SUMMON.crewPaybackGrowth ** index)) * SUMMON.crewPay[r] }
    })
    const look = { sign, signText, roof, trim, wood, wall }
    if (kind === 'egg') Object.assign(look, { shell: a, stripe: b })
    else Object.assign(look, { body: a, band: b, emblem: c })
    return { id, name, price, odds, index, look, units }
  })
export const EGGS = summonList(EGG_TABLE, 'egg')
export const CHESTS = summonList(CHEST_TABLE, 'chest')
export const PET_BY_ID = Object.fromEntries(EGGS.flatMap((e) => e.units.map((u) => [u.id, u])))
export const CREW_BY_ID = Object.fromEntries(CHESTS.flatMap((c) => c.units.map((u) => [u.id, u])))

// --- Upgrades stall (money) ---------------------------------------------------------------
export const UPGRADES = {
  luck: { name: 'LUCK', values: [1, 1.05, 1.1, 1.15, 1.2, 1.25, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2, 2.15, 2.3, 2.45, 2.6, 2.8, 3], price: 100, growth: 3.07 },
  rope: { name: 'ROPE LENGTH', values: [40, 55, 70, 85, 100, 115, 130], price: 100, growth: 4.11 },
  reel: { name: 'REEL POWER', values: [1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.75, 1.9, 2.05, 2.2, 2.4, 2.6, 2.8, 3], price: 100, growth: 2.63 },
}

// --- Rebirth + Rebirth Shop (tokens are only ever earned, 1 per rebirth) --------------------
// Rebirth resets your money. costs[n] is the price of rebirth n + 1 (half the first magnet that
// needs it); past the list each costs `after` x the previous. Money rewards scale x growth ** rebirths.
export const REBIRTH = {
  costs: [480000, 3.2e6, 2.2e7, 1.5e8, 3.8e8, 1e9, 2.6e9, 1.8e10, 1.2e11, 8e11, 5.5e12, 9.5e13, 1.7e15],
  after: 2.6,
  growth: 3,
  tokens: 1,
  max: 999,
}
export const PERKS = {
  walk: { name: 'WALK SPEED', max: 10, step: 0.02, cost: 1 },
  fish: { name: 'FISHING SPEED', max: 15, step: 0.02, cost: 1 },
  mutation: { name: 'MUTATION CHANCE', max: 30, step: 0.01, cost: 1 },
  payout: { name: 'CUSTOMER PAYOUT', max: 20, step: 0.01, cost: 1 },
  offline: { name: 'OFFLINE TIME', max: 12, step: 0.5, cost: 1, base: 6, share: 0.1 }, // hours
  auto: { name: 'AUTO REBIRTH', max: 1, step: 1, cost: 15 },
}

// --- Mutations (fishing/items.js): chance per catch, value multiplier -----------------------
export const MUTATIONS_INFO = {
  frozen: { label: 'Frozen', chance: 0.02, value: 1.5, color: '#9fe6ff' },
  gold: { label: 'Gold', chance: 1 / 128, value: 2, color: '#ffc531' },
  diamond: { label: 'Diamond', chance: 1 / 500, value: 4, color: '#5df0ff' },
  icicle: { label: 'Icicle', chance: 1 / 800, value: 5, color: '#8fc4ff' },
  festive: { label: 'Festive', chance: 1 / 1000, value: 5.5, color: '#ff4f5e' },
  blood: { label: 'Blood', chance: 1 / 1500, value: 7, color: '#d8142e' },
  cosmic: { label: 'Cosmic', chance: 1 / 3000, value: 10, color: '#a86bff' },
}

// --- Merchant: potions bought with money; they start at once and run while you play ----------
// effect: 'luck2' | 'luck4' (luck multiplier) or a mutation id (that mutation's chance x3).
const potion = (id, name, effect, minutes, price, rarity, color, chance) => ({ id, name, effect, minutes, price, rarity, color, chance })
export const MERCHANT = {
  period: 300, // s between restocks (the same stock for everyone: it is a function of the clock)
  mutationBoost: 3,
  maxSeconds: 4 * 3600, // a boost never stacks past this
  potions: [
    potion('luck2s', '2x Luck Potion', 'luck2', 15, 440, 'common', '#7dea5c', 1),
    potion('luck2l', '2x Luck Potion', 'luck2', 30, 840, 'uncommon', '#7dea5c', 0.8),
    potion('luck4s', '4x Luck Potion', 'luck4', 15, 2300, 'rare', '#c47bff', 0.5),
    potion('luck4l', '4x Luck Potion', 'luck4', 30, 3600, 'epic', '#c47bff', 0.35),
    potion('gold', 'Gold Potion', 'gold', 15, 8900, 'epic', '#ffc531', 0.35),
    potion('blood', 'Blood Potion', 'blood', 15, 28000, 'legendary', '#d8142e', 0.18),
    potion('diamond', 'Diamond Potion', 'diamond', 15, 45000, 'mythic', '#5df0ff', 0.1),
    potion('cosmic', 'Cosmic Potion', 'cosmic', 15, 140000, 'mythic', '#a86bff', 0.08),
    potion('icicle', 'Icicle Potion', 'icicle', 15, 65000, 'mythic', '#8fc4ff', 0.1),
    potion('festive', 'Festive Potion', 'festive', 15, 120000, 'mythic', '#ff4f5e', 0.08),
  ],
}

// --- Rewards (src/ui/rewards.js + the windows in src/ui/) ------------------------------------
// Money rewards are x REBIRTH.growth ** rebirths, so they keep pace with the economy.
// Reward entries: { money } | { potion: MERCHANT potion id, n? } | { item: catch id, mutation? }.
export const REWARDS = {
  // Daily Login: a 7-day calendar on the server's UTC days (backend daily.ts; local fallback offline).
  daily: [
    { money: 250 },
    { item: 'ship_bell', mutation: 'gold' },
    { item: 'compass', mutation: 'diamond', money: 1000 },
    { item: 'royal_crown', money: 10000 },
    { potion: 'luck4s' },
    { item: 'diving_helmet', mutation: 'diamond', money: 25000 },
    { item: 'ice_heart', mutation: 'cosmic', potion: 'luck4l', jackpot: true },
  ],
  // Playtime Gifts: unlocked by time played today (UTC), reset each day.
  gifts: [
    { at: 60, money: 100 },
    { at: 180, potion: 'luck2s' },
    { at: 360, money: 300 },
    { at: 600, item: 'old_lantern' },
    { at: 900, money: 1000 },
    { at: 1800, money: 4000, potion: 'luck4s' },
    { at: 3600, item: 'treasure_chest', money: 15000, potion: 'luck2l' },
    { at: 7200, money: 60000, potion: 'luck4l', best: true },
  ],
  // Daily Bounties: reset each UTC day. kind: 'catch' (n catches), 'rare' (n catches of `rarity` or
  // better), 'sell' ($ of sales, scaled like money rewards).
  bounties: [
    { id: 'catch', kind: 'catch', goal: 15, label: 'Catch 15 treasures', reward: { money: 500 } },
    { id: 'rare', kind: 'rare', rarity: 'rare', goal: 3, label: 'Catch 3 Rare or better', reward: { potion: 'luck2s' } },
    { id: 'epic', kind: 'rare', rarity: 'epic', goal: 1, label: 'Catch an Epic or better', reward: { money: 2500 } },
    { id: 'sell', kind: 'sell', goal: 2000, label: 'Sell treasure worth', reward: { money: 1500 } },
  ],
  // Extra pet / crew slots, bought with money only (index = slots already bought).
  slots: { pet: [5500, 65000], crew: [8900, 100000] },
  offlineTimes: 10, // "Claim x10" on Welcome Back...
  offlinePrice: 5, // ...costs this many times the earnings ($, so the boost is +4x net)
}
