import { BoxGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, OctahedronGeometry, TorusGeometry } from 'three'

// Blocky procedural magnets for the shop (icons, the 3D preview and the stall's
// display): an upside-down U (arc on top, legs down, coloured tips), varied by
// each magnet's `look` { body, tip, glow, shape } from MAGNETS in config.
// Height ~1.6 units, feet at y = 0.

const mats = new Map()
function mat(color, { metal = 0.25, rough = 0.4, glow = null } = {}) {
  const key = `${color}|${metal}|${rough}|${glow}`
  let m = mats.get(key)
  if (!m) {
    m = new MeshStandardMaterial({ color, metalness: metal, roughness: rough })
    if (glow) {
      m.emissive.set(glow)
      m.emissiveIntensity = 0.8
    }
    mats.set(key, m)
  }
  return m
}

const geos = new Map()
function geo(key, make) {
  let g = geos.get(key)
  if (!g) geos.set(key, (g = make()))
  return g
}

function part(parent, g, m, x, y, z, rx = 0, ry = 0, rz = 0) {
  const mesh = new Mesh(g, m)
  mesh.position.set(x, y, z)
  mesh.rotation.set(rx, ry, rz)
  mesh.castShadow = true
  parent.add(mesh)
  return mesh
}

export function buildMagnet(look) {
  const g = new Group()
  const body = mat(look.body)
  const tip = mat(look.tip, { metal: 0.6, rough: 0.25, glow: look.glow ? look.glow : null })
  const dark = mat('#2c3038', { metal: 0.7, rough: 0.35 })
  const R = 0.42 // arc radius (to the tube's centre)
  const T = 0.17 // tube half-thickness
  const legH = 0.55
  const top = legH + 0.25 // the arc's centre height

  if (look.shape === 'block') {
    const w = R * 2 + T * 2
    part(g, geo('blockTop', () => new BoxGeometry(w, T * 2, T * 2.2)), body, 0, top + R, 0)
    const legLen = top + R - 0.2 // from just above the tips up into the bar
    for (const s of [-1, 1]) part(g, geo('blockLeg', () => new BoxGeometry(T * 2, legLen, T * 2.2)), body, s * R, 0.2 + legLen / 2, 0)
  } else {
    part(g, geo('arc', () => new TorusGeometry(R, T, 10, 18, Math.PI)), body, 0, top, 0)
    for (const s of [-1, 1]) part(g, geo('leg', () => new BoxGeometry(T * 2, legH, T * 2)), body, s * R, top - legH / 2, 0)
  }
  // Tips (the poles) at the feet.
  for (const s of [-1, 1]) part(g, geo('tip', () => new BoxGeometry(T * 2.25, 0.22, T * 2.25)), tip, s * R, 0.11, 0)

  // The eye on top for the rope.
  part(g, geo('eye', () => new TorusGeometry(0.11, 0.035, 6, 12)), dark, 0, top + R + T + 0.1, 0)

  const accent = mat(look.glow || look.tip, { metal: 0.4, rough: 0.3, glow: look.glow })
  if (look.shape === 'spiky') {
    for (let i = 0; i < 5; i++) {
      const a = (Math.PI * (i + 0.5)) / 5
      part(g, geo('spike', () => new ConeGeometry(0.08, 0.3, 5)), accent, Math.cos(a) * (R + T), top + Math.sin(a) * (R + T) + 0.05, 0, 0, 0, a - Math.PI / 2)
    }
  } else if (look.shape === 'orbit') {
    const ring = part(g, geo('orbit', () => new TorusGeometry(R + 0.36, 0.035, 6, 32)), accent, 0, top + 0.05, 0, Math.PI / 2.4, 0, 0.3)
    ring.castShadow = false
    part(g, geo('core', () => new OctahedronGeometry(0.14)), accent, 0, top, 0)
  } else if (look.shape === 'crystal') {
    for (const [x, y, s] of [[-0.18, top + R + 0.12, 0.13], [0.16, top + R + 0.16, 0.17], [0, top + R + 0.26, 0.11]])
      part(g, geo(`cr${s}`, () => new OctahedronGeometry(s).scale(0.7, 1.4, 0.7)), accent, x, y, 0.05)
  } else if (look.glow) {
    part(g, geo('gem', () => new CylinderGeometry(0.1, 0.1, 0.06, 8)), accent, 0, top + R + T * 0.2, T + 0.01, Math.PI / 2)
  }
  return g
}
