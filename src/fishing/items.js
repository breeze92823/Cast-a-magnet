import {
  Box3,
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  OctahedronGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three'
import { MUTATIONS_INFO } from '../config.js'

// The catch table: every treasure the magnet can pull out of the ice hole, its
// rarity, its "1 in N" odds, its weight range (kg) and its base value ($), plus
// a blocky procedural model for the reveal and the bag.
//
// Luck divides the odds: a cast rolls from the rarest item down, each with a
// luck / odds chance, and the first that hits is the catch. So luck keeps
// mattering all game (twice the luck = half the wait for every rare thing), and
// the odds jump by rarity so each tier belongs to a stage of the game: about luck 1-5
// in the first half hour (Rares), 5-25 by 3 h (Epics), 25-150 by 15 h (Legendaries),
// 150-1000 later (Heart of Ice) and 1000+ at the end (Kraken Eye).

export const RARITIES = {
  common: { label: 'COMMON', color: '#d9e2ea', dark: '#55616d', tier: 0 },
  uncommon: { label: 'UNCOMMON', color: '#7dea5c', dark: '#1f7a2c', tier: 1 },
  rare: { label: 'RARE', color: '#4fb8ff', dark: '#1550a8', tier: 2 },
  epic: { label: 'EPIC', color: '#c47bff', dark: '#5a1fa8', tier: 3 },
  legendary: { label: 'LEGENDARY', color: '#ffcb3a', dark: '#a86a00', tier: 4 },
  mythic: { label: 'MYTHIC', color: '#ff5d93', dark: '#9a0f45', tier: 5 },
}

// [id, name, rarity, odds (1 in N at luck 1), kg [min, max], value $]
const TABLE = [
  ['rusty_can', 'Rusty Can', 'common', 2, [0.12, 0.4], 3],
  ['old_boot', 'Old Boot', 'common', 3, [0.5, 1.6], 4],
  ['glass_bottle', 'Glass Bottle', 'common', 3, [0.3, 0.7], 4],
  ['bent_spoon', 'Bent Spoon', 'common', 4, [0.04, 0.1], 5],
  ['tin_cup', 'Tin Cup', 'common', 5, [0.15, 0.35], 6],
  ['ice_cube', 'Ice Cube', 'common', 6, [0.5, 2], 7],
  ['seaweed', 'Frozen Seaweed', 'common', 8, [0.2, 0.9], 9],
  ['broken_plate', 'Broken Plate', 'common', 10, [0.3, 0.6], 12],
  ['lost_mitten', 'Lost Mitten', 'uncommon', 25, [0.08, 0.2], 35],
  ['rusty_key', 'Rusty Key', 'uncommon', 30, [0.05, 0.15], 42],
  ['toy_duck', 'Toy Duck', 'uncommon', 35, [0.1, 0.3], 49],
  ['old_phone', 'Old Phone', 'uncommon', 40, [0.15, 0.4], 56],
  ['fishing_lure', 'Fishing Lure', 'uncommon', 50, [0.05, 0.2], 70],
  ['horseshoe', 'Lucky Horseshoe', 'uncommon', 60, [0.4, 0.9], 84],
  ['silver_coin', 'Silver Coin', 'rare', 150, [0.02, 0.05], 240],
  ['frozen_fish', 'Frozen Fish', 'rare', 200, [1, 4], 320],
  ['compass', 'Old Compass', 'rare', 250, [0.2, 0.5], 400],
  ['old_lantern', 'Old Lantern', 'rare', 300, [1, 2.5], 480],
  ['ship_bell', 'Ship Bell', 'rare', 400, [4, 9], 640],
  ['gold_ring', 'Gold Ring', 'epic', 1500, [0.01, 0.03], 3000],
  ['antique_anchor', 'Antique Anchor', 'epic', 2000, [8, 18], 4000],
  ['diving_helmet', 'Diving Helmet', 'epic', 3000, [6, 14], 6000],
  ['cannon_ball', 'Pirate Cannonball', 'epic', 4000, [5, 12], 8000],
  ['treasure_chest', 'Treasure Chest', 'legendary', 20000, [10, 22], 50000],
  ['golden_trident', 'Golden Trident', 'legendary', 35000, [6, 14], 87500],
  ['royal_crown', 'Royal Crown', 'legendary', 60000, [1.5, 4], 150000],
  ['ice_heart', 'Heart of Ice', 'mythic', 500000, [3, 8], 1500000],
  ['kraken_eye', 'Kraken Eye', 'mythic', 2500000, [12, 24], 7500000],
]

export const ITEMS = TABLE.map(([id, name, rarity, odds, kg, value]) => ({ id, name, rarity, odds, kg, value }))
export const ITEM_BY_ID = Object.fromEntries(ITEMS.map((i) => [i.id, i]))
export const MUTATIONS = ['', ...Object.keys(MUTATIONS_INFO)] // index entries per item: plain + each mutation
export const INDEX_TOTAL = ITEMS.length * MUTATIONS.length

const BY_RARITY = Object.keys(MUTATIONS_INFO).sort((a, b) => MUTATIONS_INFO[a].chance - MUTATIONS_INFO[b].chance)
const RAREST_FIRST = [...ITEMS].sort((a, b) => b.odds - a.odds)
const tierOf = (it) => RARITIES[it.rarity].tier

// Chance one cast at `luck` lands an item of rarity tier `tier` or better.
export function chanceAtLeast(luck, tier) {
  let miss = 1
  for (const it of ITEMS) if (tierOf(it) >= tier) miss *= 1 - Math.min(1, luck / it.odds)
  return 1 - miss
}

// Picks an item of exactly `tier`, the commoner ones more often (1 / odds).
function pickOfTier(tier) {
  const pool = ITEMS.filter((it) => tierOf(it) === tier)
  let r = Math.random() * pool.reduce((s, it) => s + 1 / it.odds, 0)
  for (const it of pool) if ((r -= 1 / it.odds) <= 0) return it
  return pool[pool.length - 1]
}

// One catch, rolled with `luck` (>= 0.25). chanceOf(mutation) is its chance this cast; a catch
// has at most one mutation (the rarest is rolled first). `minTier` (pity, first catch) lifts a
// catch below that rarity to one of it.
export function rollCatch(luck, chanceOf, minTier = 0) {
  let item = null
  for (const it of RAREST_FIRST) {
    if (Math.random() < luck / it.odds) {
      item = it
      break
    }
  }
  if (!item) item = pickOfTier(0)
  if (tierOf(item) < minTier) item = pickOfTier(minTier)
  // Weight leans light (most catches are small for their kind).
  const t = Math.pow(Math.random(), 1.6)
  const kg = item.kg[0] + (item.kg[1] - item.kg[0]) * t
  const mutation = BY_RARITY.find((m) => Math.random() < chanceOf(m)) || ''
  const sizeBonus = 0.8 + 0.5 * t
  const value = Math.max(1, Math.round(item.value * sizeBonus * (mutation ? MUTATIONS_INFO[mutation].value : 1)))
  return {
    id: item.id,
    name: (mutation ? `${MUTATIONS_INFO[mutation].label} ` : '') + item.name,
    rarity: item.rarity,
    odds: item.odds,
    kg: Math.round(kg * 100) / 100,
    value,
    mutation,
  }
}

export const formatKg = (kg) => (kg >= 100 ? kg.toFixed(0) : kg >= 10 ? kg.toFixed(1) : kg.toFixed(2))
export function formatMoney(n) {
  const units = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']]
  for (const [v, s] of units) if (n >= v) return `$${(n / v).toFixed(n / v >= 100 ? 0 : 1).replace(/\.0$/, '')}${s}`
  return `$${Math.floor(n)}`
}

// --- Models ---------------------------------------------------------------------------
// Blocky, chunky, bright: boxes, cylinders and tori with flat colours, like toy props.

const matCache = new Map()
function M(color, { metal = 0, rough = 0.55, emissive = null, ei = 0.6, opacity = 1 } = {}) {
  const key = `${color}|${metal}|${rough}|${emissive}|${ei}|${opacity}`
  let m = matCache.get(key)
  if (!m) {
    m = new MeshStandardMaterial({ color, metalness: metal, roughness: rough })
    if (emissive) {
      m.emissive.set(emissive)
      m.emissiveIntensity = ei
    }
    if (opacity < 1) {
      m.transparent = true
      m.opacity = opacity
      m.depthWrite = false
    }
    matCache.set(key, m)
  }
  return m
}

function part(g, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new Mesh(geo, mat)
  m.position.set(x, y, z)
  m.rotation.set(rx, ry, rz)
  m.castShadow = true
  g.add(m)
  return m
}
const box = (w, h, d) => new BoxGeometry(w, h, d)
const cyl = (rt, rb, h, s = 20) => new CylinderGeometry(rt, rb, h, s)
const sph = (r, w = 16, h = 12) => new SphereGeometry(r, w, h)
const tor = (R, r, arc = Math.PI * 2, rs = 10, ts = 28) => new TorusGeometry(R, r, rs, ts, arc)

const RUST = '#b86a2e'
const IRON = '#4a5260'
const SILVER = '#c8d2dc'
const GOLD = '#ffc531'
const BRASS = '#d9a441'

const BUILDERS = {
  rusty_can(g) {
    part(g, cyl(0.38, 0.38, 1.0), M(RUST, { metal: 0.4, rough: 0.7 }), 0, 0.5)
    part(g, cyl(0.39, 0.39, 0.42), M('#e24b3b'), 0, 0.5)
    part(g, cyl(0.36, 0.36, 0.05), M(SILVER, { metal: 0.7, rough: 0.3 }), 0, 1.01)
    part(g, tor(0.37, 0.035), M(SILVER, { metal: 0.7, rough: 0.3 }), 0, 1.01, 0, Math.PI / 2)
  },
  old_boot(g) {
    const leather = M('#7a4a2a', { rough: 0.8 })
    part(g, box(0.55, 1.0, 0.55), leather, 0, 0.75, -0.15)
    part(g, box(0.56, 0.42, 1.1), leather, 0, 0.3, 0.1)
    part(g, box(0.6, 0.12, 1.15), M('#2b211b'), 0, 0.06, 0.1)
    part(g, box(0.6, 0.12, 0.6), M('#5c3520'), 0, 1.22, -0.15)
    for (let i = 0; i < 3; i++) part(g, box(0.4, 0.05, 0.05), M('#e8d9b8'), 0, 0.55 + i * 0.18, 0.13)
  },
  glass_bottle(g) {
    const glass = M('#3fb56a', { rough: 0.1, opacity: 0.75, emissive: '#1b6e3a', ei: 0.3 })
    part(g, cyl(0.34, 0.34, 0.9), glass, 0, 0.45)
    part(g, cyl(0.14, 0.32, 0.3), glass, 0, 1.05)
    part(g, cyl(0.13, 0.13, 0.35), glass, 0, 1.35)
    part(g, cyl(0.11, 0.11, 0.18), M('#c89a62'), 0, 1.6)
    part(g, box(0.4, 0.3, 0.05), M('#f1e6c8'), 0, 0.5, 0.33)
  },
  bent_spoon(g) {
    const s = M(SILVER, { metal: 0.85, rough: 0.25 })
    part(g, box(0.14, 1.2, 0.06), s, 0, 0.6, 0, 0, 0, 0.2)
    const bowl = part(g, sph(0.3), s, -0.17, 1.3, 0)
    bowl.scale.set(0.8, 1.1, 0.35)
  },
  tin_cup(g) {
    const t = M('#9aa7b4', { metal: 0.6, rough: 0.4 })
    part(g, cyl(0.42, 0.36, 0.8), t, 0, 0.4)
    part(g, cyl(0.36, 0.36, 0.02), M('#5a6570'), 0, 0.8)
    part(g, tor(0.24, 0.06, Math.PI), t, 0.42, 0.42, 0, 0, 0, -Math.PI / 2)
  },
  ice_cube(g) {
    part(g, box(1, 1, 1), M('#bfeaff', { rough: 0.05, opacity: 0.7, emissive: '#5bc6ff', ei: 0.5 }), 0, 0.5, 0, 0.2, 0.5, 0.1)
    part(g, box(0.5, 0.5, 0.5), M('#ffffff', { emissive: '#bfeaff', ei: 0.9 }), 0, 0.5, 0, 0.2, 0.5, 0.1)
  },
  seaweed(g) {
    const greens = ['#2e9b57', '#3fbf6a', '#237a45']
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2
      part(g, box(0.16, 1.3 + (i % 2) * 0.3, 0.08), M(greens[i % 3], { emissive: '#7fe6ff', ei: 0.08 }), Math.cos(a) * 0.15, 0.65, Math.sin(a) * 0.15, 0, a, 0.25 * Math.cos(a * 2))
    }
    part(g, box(0.6, 0.15, 0.6), M('#bfeaff', { opacity: 0.6 }), 0, 0.07)
  },
  broken_plate(g) {
    part(g, new CylinderGeometry(0.75, 0.6, 0.1, 28, 1, false, 0, Math.PI * 1.45), M('#f4f6fb'), 0, 0.75, 0, Math.PI / 2, 0, 0)
    part(g, new TorusGeometry(0.66, 0.04, 6, 28, Math.PI * 1.45), M('#3a6fd8'), 0, 0.75, 0.06, 0, 0, Math.PI / 2)
  },
  lost_mitten(g) {
    const red = M('#e2363f', { rough: 0.9 })
    part(g, box(0.75, 0.95, 0.32), red, 0, 0.8)
    const top = part(g, sph(0.38), red, 0, 1.25)
    top.scale.set(1, 0.7, 0.45)
    part(g, box(0.25, 0.45, 0.3), red, 0.48, 0.85, 0, 0, 0, -0.5)
    part(g, box(0.85, 0.3, 0.4), M('#ffffff', { rough: 1 }), 0, 0.25)
    for (let i = 0; i < 3; i++) part(g, box(0.12, 0.12, 0.34), M('#ffffff'), -0.2 + i * 0.2, 0.8, 0)
  },
  rusty_key(g) {
    const r = M(RUST, { metal: 0.5, rough: 0.6 })
    part(g, tor(0.32, 0.09), r, 0, 1.25)
    part(g, box(0.14, 1.1, 0.14), r, 0, 0.5)
    part(g, box(0.32, 0.14, 0.14), r, 0.16, 0.12)
    part(g, box(0.22, 0.14, 0.14), r, 0.11, 0.36)
  },
  toy_duck(g) {
    const y = M('#ffd21f', { rough: 0.35 })
    const body = part(g, sph(0.6), y, 0, 0.55)
    body.scale.set(1, 0.8, 1.25)
    part(g, sph(0.38), y, 0, 1.15, 0.35)
    part(g, box(0.34, 0.12, 0.3), M('#ff8a1f'), 0, 1.1, 0.75)
    for (const s of [-1, 1]) part(g, sph(0.07, 8, 6), M('#111111'), s * 0.2, 1.25, 0.65)
    part(g, box(0.3, 0.3, 0.4), y, 0, 0.85, -0.7, 0.6)
  },
  old_phone(g) {
    const blue = M('#2f8fdd', { rough: 0.45 })
    part(g, box(0.75, 1.55, 0.35), blue, 0, 0.78)
    part(g, box(0.5, 0.45, 0.06), M('#1b2a3d'), 0, 1.2, 0.17)
    part(g, box(0.4, 0.34, 0.07), M('#c8f2a2', { emissive: '#9be36b', ei: 0.35 }), 0, 1.2, 0.19)
    part(g, box(0.36, 0.12, 0.06), M('#9fd4ff'), 0, 0.88, 0.18)
    const key = M('#d6ecff')
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) part(g, box(0.15, 0.1, 0.06), key, -0.2 + c * 0.2, 0.68 - r * 0.15, 0.18)
    part(g, cyl(0.06, 0.06, 0.4, 8), M('#1b2a3d'), 0.22, 1.72)
  },
  fishing_lure(g) {
    const body = part(g, sph(0.35), M('#ff3b3b', { rough: 0.3 }), 0, 0.9)
    body.scale.set(0.7, 1.6, 0.7)
    part(g, cyl(0.25, 0.25, 0.3), M('#ffffff'), 0, 0.75)
    for (const s of [-1, 1]) part(g, sph(0.08, 8, 6), M('#111111'), s * 0.15, 1.3, 0.12)
    const hook = M(SILVER, { metal: 0.9, rough: 0.2 })
    part(g, tor(0.16, 0.03, Math.PI * 1.4), hook, 0, 0.25, 0, 0, 0, Math.PI * 0.3)
    part(g, box(0.04, 0.3, 0.04), hook, 0, 0.45)
  },
  horseshoe(g) {
    const m = M('#8f9aa6', { metal: 0.7, rough: 0.35 })
    part(g, tor(0.55, 0.16, Math.PI * 1.35), m, 0, 0.75, 0, 0, 0, -Math.PI * 0.175)
    const nail = M('#2a2f36')
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI * 0.1 + (i / 5) * Math.PI * 1.15
      part(g, box(0.08, 0.08, 0.36), nail, Math.cos(a) * 0.55, 0.75 + Math.sin(a) * 0.55, 0)
    }
  },
  silver_coin(g) {
    const s = M(SILVER, { metal: 0.95, rough: 0.2 })
    part(g, cyl(0.75, 0.75, 0.14, 32), s, 0, 0.8, 0, Math.PI / 2)
    part(g, cyl(0.55, 0.55, 0.17, 32), M('#e8eef4', { metal: 0.95, rough: 0.15 }), 0, 0.8, 0, Math.PI / 2)
    part(g, box(0.18, 0.5, 0.2), s, 0, 0.8, 0)
  },
  frozen_fish(g) {
    const fish = new Group()
    const body = part(fish, sph(0.5), M('#5d9bd6', { metal: 0.4, rough: 0.3 }), 0, 0, 0)
    body.scale.set(1.6, 0.8, 0.45)
    part(fish, new ConeGeometry(0.4, 0.6, 4), M('#3d78b8'), -0.95, 0, 0, 0, 0, Math.PI / 2)
    part(fish, sph(0.08, 8, 6), M('#111111'), 0.55, 0.1, 0.2)
    fish.position.y = 0.75
    g.add(fish)
    part(g, box(2.1, 1.3, 0.9), M('#cfefff', { rough: 0.05, opacity: 0.55, emissive: '#6ccfff', ei: 0.4 }), 0, 0.75)
  },
  compass(g) {
    const brass = M(BRASS, { metal: 0.8, rough: 0.3 })
    part(g, cyl(0.7, 0.7, 0.2, 32), brass, 0, 0.8, 0, Math.PI / 2)
    part(g, cyl(0.58, 0.58, 0.22, 32), M('#f6f0dc'), 0, 0.8, 0.01, Math.PI / 2)
    part(g, new ConeGeometry(0.1, 0.45, 4), M('#e23b3b'), 0, 1.02, 0.13)
    part(g, new ConeGeometry(0.1, 0.45, 4), M('#3466d8'), 0, 0.58, 0.13, 0, 0, Math.PI)
    part(g, tor(0.14, 0.05), brass, 0, 1.58)
  },
  old_lantern(g) {
    const frame = M('#2f343c', { metal: 0.6, rough: 0.4 })
    part(g, box(0.8, 0.15, 0.8), frame, 0, 0.08)
    part(g, box(0.62, 0.9, 0.62), M('#ffd56a', { emissive: '#ffb02e', ei: 1.4, opacity: 0.85 }), 0, 0.6)
    for (const [x, z] of [[-0.33, -0.33], [0.33, -0.33], [-0.33, 0.33], [0.33, 0.33]]) part(g, box(0.08, 0.95, 0.08), frame, x, 0.6, z)
    part(g, new ConeGeometry(0.55, 0.4, 4), frame, 0, 1.25, 0, 0, Math.PI / 4)
    part(g, tor(0.22, 0.05, Math.PI), frame, 0, 1.45)
  },
  ship_bell(g) {
    const bronze = M('#c98a3a', { metal: 0.85, rough: 0.3 })
    part(g, cyl(0.38, 0.75, 1.1, 24), bronze, 0, 0.7)
    part(g, cyl(0.8, 0.8, 0.12, 24), bronze, 0, 0.18)
    part(g, sph(0.38, 16, 8), bronze, 0, 1.25)
    part(g, tor(0.18, 0.06), M(IRON, { metal: 0.6 }), 0, 1.68)
    part(g, sph(0.15, 10, 8), M(IRON), 0, 0.05)
  },
  gold_ring(g) {
    part(g, tor(0.55, 0.12, Math.PI * 2, 12, 40), M(GOLD, { metal: 1, rough: 0.15, emissive: '#b07a00', ei: 0.25 }), 0, 0.7)
    part(g, new OctahedronGeometry(0.28), M('#ff3d6e', { rough: 0.05, emissive: '#ff1f55', ei: 0.7 }), 0, 1.38)
    part(g, cyl(0.22, 0.14, 0.15, 6), M(GOLD, { metal: 1, rough: 0.2 }), 0, 1.22)
  },
  antique_anchor(g) {
    const iron = M('#3b4656', { metal: 0.6, rough: 0.5 })
    part(g, box(0.22, 1.7, 0.22), iron, 0, 1.0)
    part(g, tor(0.24, 0.08), iron, 0, 2.05)
    part(g, box(1.0, 0.18, 0.2), iron, 0, 1.6)
    part(g, tor(0.75, 0.11, Math.PI), iron, 0, 0.9, 0, 0, 0, Math.PI)
    for (const s of [-1, 1]) part(g, new ConeGeometry(0.2, 0.45, 4), iron, s * 0.75, 1.0, 0, 0, 0, s * -0.5)
  },
  diving_helmet(g) {
    const brass = M(BRASS, { metal: 0.9, rough: 0.25 })
    part(g, sph(0.85, 24, 16), brass, 0, 1.0)
    part(g, cyl(0.95, 1.05, 0.35, 24), brass, 0, 0.18)
    part(g, cyl(0.38, 0.38, 0.12, 24), M('#7fd3ff', { rough: 0.05, emissive: '#2a8fd0', ei: 0.4 }), 0, 1.0, 0.83, Math.PI / 2)
    part(g, tor(0.4, 0.07), brass, 0, 1.0, 0.86)
    for (const s of [-1, 1]) {
      part(g, cyl(0.2, 0.2, 0.1, 16), M('#7fd3ff', { rough: 0.05 }), s * 0.82, 1.05, 0, 0, 0, Math.PI / 2)
      part(g, tor(0.22, 0.05), brass, s * 0.85, 1.05, 0, 0, Math.PI / 2)
    }
    for (let i = 0; i < 8; i++) part(g, sph(0.06, 6, 4), M(IRON), Math.cos((i / 8) * Math.PI * 2) * 0.98, 0.34, Math.sin((i / 8) * Math.PI * 2) * 0.98)
  },
  cannon_ball(g) {
    part(g, sph(0.75, 24, 16), M('#22262d', { metal: 0.7, rough: 0.35 }), 0, 0.75)
    part(g, cyl(0.12, 0.12, 0.2, 10), M('#3a3f47'), 0, 1.55)
    part(g, box(0.05, 0.3, 0.05), M('#d9c08a'), 0.05, 1.75, 0, 0, 0, 0.4)
    part(g, sph(0.08, 6, 4), M('#ffb02e', { emissive: '#ff7a00', ei: 2 }), 0.12, 1.9)
  },
  treasure_chest(g) {
    const wood = M('#8a4f25', { rough: 0.7 })
    const gold = M(GOLD, { metal: 1, rough: 0.25, emissive: '#a86a00', ei: 0.3 })
    part(g, box(1.6, 0.9, 1.0), wood, 0, 0.45)
    part(g, new CylinderGeometry(0.5, 0.5, 1.6, 18, 1, false, 0, Math.PI), wood, 0, 0.9, -0.05, 0, 0, Math.PI / 2).rotation.set(-0.6, 0, Math.PI / 2)
    for (const x of [-0.6, 0.6]) part(g, box(0.14, 0.94, 1.04), gold, x, 0.45)
    part(g, box(1.64, 0.12, 1.04), gold, 0, 0.88)
    part(g, box(0.28, 0.34, 0.1), gold, 0, 0.75, 0.52)
    for (let i = 0; i < 7; i++) part(g, cyl(0.12, 0.12, 0.04, 12), M(GOLD, { metal: 1, rough: 0.2, emissive: '#ffb000', ei: 0.6 }), -0.45 + i * 0.15, 1.0 + (i % 2) * 0.05, 0.15 + (i % 3) * 0.08, 0.3, 0, 0.2)
    part(g, new OctahedronGeometry(0.16), M('#3dd9ff', { emissive: '#3dd9ff', ei: 1 }), 0.2, 1.12, 0.2)
  },
  golden_trident(g) {
    const gold = M(GOLD, { metal: 1, rough: 0.15, emissive: '#c07a00', ei: 0.4 })
    part(g, cyl(0.08, 0.08, 2.0, 10), gold, 0, 1.0)
    part(g, box(0.9, 0.14, 0.14), gold, 0, 2.0)
    for (const x of [-0.42, 0, 0.42]) {
      part(g, box(0.12, x === 0 ? 0.8 : 0.6, 0.12), gold, x, x === 0 ? 2.4 : 2.3)
      part(g, new ConeGeometry(0.12, 0.3, 4), gold, x, x === 0 ? 2.95 : 2.75)
    }
    part(g, new OctahedronGeometry(0.16), M('#3dd9ff', { emissive: '#3dd9ff', ei: 1.4 }), 0, 1.85, 0.1)
  },
  royal_crown(g) {
    const gold = M(GOLD, { metal: 1, rough: 0.15, emissive: '#b07a00', ei: 0.35 })
    part(g, cyl(0.75, 0.68, 0.5, 28, 1), gold, 0, 0.35)
    const gems = ['#ff2e55', '#2ec8ff', '#3dff8a', '#ff2e55', '#2ec8ff']
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2
      part(g, new ConeGeometry(0.17, 0.55, 4), gold, Math.sin(a) * 0.68, 0.85, Math.cos(a) * 0.68)
      part(g, sph(0.1, 10, 8), gold, Math.sin(a) * 0.68, 1.15, Math.cos(a) * 0.68)
      part(g, new OctahedronGeometry(0.11), M(gems[i], { emissive: gems[i], ei: 0.9 }), Math.sin(a) * 0.76, 0.35, Math.cos(a) * 0.76)
    }
    part(g, cyl(0.62, 0.62, 0.3, 28), M('#a8152e', { rough: 0.9 }), 0, 0.55)
  },
  ice_heart(g) {
    const ice = M('#9ff0ff', { rough: 0.05, opacity: 0.85, emissive: '#36d4ff', ei: 1.3 })
    for (const s of [-1, 1]) part(g, sph(0.45, 18, 14), ice, s * 0.32, 1.25)
    part(g, new ConeGeometry(0.75, 1.0, 24), ice, 0, 0.75, 0, Math.PI)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      part(g, new OctahedronGeometry(0.15), M('#ffffff', { emissive: '#bff6ff', ei: 1.5 }), Math.cos(a) * 1.1, 1.0 + Math.sin(a * 2) * 0.3, Math.sin(a) * 0.3)
    }
  },
  kraken_eye(g) {
    part(g, sph(0.8, 24, 18), M('#eefbe8', { rough: 0.2 }), 0, 1.0)
    part(g, cyl(0.48, 0.48, 0.1, 24), M('#9b3dff', { emissive: '#7a1fff', ei: 0.9 }), 0, 1.0, 0.76, Math.PI / 2)
    part(g, box(0.12, 0.6, 0.08), M('#0a0a12'), 0, 1.0, 0.82)
    const purple = M('#7b2fa8', { rough: 0.5 })
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4
      part(g, tor(0.4, 0.1, Math.PI * 1.2), purple, Math.cos(a) * 0.75, 0.3, Math.sin(a) * 0.75 - 0.2, 0, a, 0)
    }
  },
}

const iceShell = (color) => M(color, { rough: 0.05, opacity: 0.4, emissive: color, ei: 0.6 })

// A fresh model of the item, its feet at y = 0, scaled to `height` m tall.
export function buildItemModel(id, mutation = '', height = 1.6) {
  const g = new Group()
  ;(BUILDERS[id] || BUILDERS.rusty_can)(g)
  const bounds = new Box3().setFromObject(g)
  const size = bounds.getSize(new Vector3())
  if (mutation && MUTATIONS_INFO[mutation]) {
    const shell = new Mesh(new IcosahedronGeometry(1, 1), iceShell(MUTATIONS_INFO[mutation].color))
    const c = bounds.getCenter(new Vector3())
    shell.position.copy(c)
    shell.scale.set(size.x * 0.75 + 0.15, size.y * 0.7 + 0.15, size.z * 0.75 + 0.15)
    g.add(shell)
  }
  const s = height / Math.max(size.y, size.x, 0.01)
  g.scale.setScalar(s)
  g.position.y = -bounds.min.y * s
  const wrap = new Group()
  wrap.add(g)
  return wrap
}

// The player's magnet: a chunky red horseshoe with steel tips (as held, cast and dived).
export function buildMagnetModel(scale = 1) {
  const g = new Group()
  const red = M('#d8242e', { rough: 0.35, metal: 0.2 })
  const blue = M('#2b5fe0', { rough: 0.35, metal: 0.2 })
  const steel = M('#e9eef3', { metal: 0.8, rough: 0.25 })
  const arcL = part(g, tor(0.32, 0.12, Math.PI / 2, 10, 14), red, 0, 0, 0, 0, 0, Math.PI)
  const arcR = part(g, tor(0.32, 0.12, Math.PI / 2, 10, 14), blue, 0, 0, 0, 0, 0, Math.PI * 1.5)
  arcL.castShadow = arcR.castShadow = true
  part(g, box(0.24, 0.32, 0.24), red, -0.32, 0.16, 0)
  part(g, box(0.24, 0.32, 0.24), blue, 0.32, 0.16, 0)
  part(g, box(0.26, 0.16, 0.26), steel, -0.32, 0.38, 0)
  part(g, box(0.26, 0.16, 0.26), steel, 0.32, 0.38, 0)
  part(g, tor(0.09, 0.03), M('#3a3f47', { metal: 0.7 }), 0, -0.48, 0) // the rope eye
  g.scale.setScalar(scale)
  return g
}
