import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Euler,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three'
import { DOCKS, WATER } from './config.js'
import { RAPIER, addFixed, removeFixed } from './physics.js'
import { bake } from './bake.js'
import { fontReady, label, neon, std } from './propkit.js'
import { mulberry32, paintDockSign, paintFishingMat, paintStudDeck, paintUpgradeSign, toTexture } from './textures.js'

// The lobby: an octagonal plaza (snowy circle and a pine in the middle) with a
// dock on each of its eight edges. Every dock is the same build:
//   plaza edge -> fenced gangway -> wooden name arch -> ice-block arch ->
//   wide deck with 2 x 4 display stands on dark pads either side of the path ->
//   "FISHING SPOT" mat at the end, the plot upgrade board in the corner, and an
//   ice hole out on the frozen sea past the end fence.
//
// Everything is built in each dock's local frame (+Z out to sea), then the
// whole lobby is baked into one mesh per material (a few dozen draw calls in
// total). Only the eight name boards and upgrade boards keep their own material (their texture).
// Colliders are plain Rapier cuboids/cylinders/hulls, no trimeshes.
//
// Upgraded docks grow upward: each extra floor (DOCKS.floors) is another deck over the stands
// with its own 2 x 4 stands, reached by an outside staircase whose flights alternate sides.
// Floors are built per dock, baked on their own and rebuilt (meshes + colliders) by setFloors.

const D = DOCKS
const C = D.colors
const F = D.fence
const TOP = 0 // deck surface height
const BODY_END = D.bodyStart + D.length

// --- Geometry helpers ---------------------------------------------------------------

// UVs in metres from the vertex positions (top faces use x/z, sides the axis along
// the face), so every slab shares one tiling deck texture without stretching.
function metreUV(geo, tile = D.tile) {
  const p = geo.attributes.position
  const n = geo.attributes.normal
  const uv = geo.attributes.uv
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(n.getX(i))
    const ny = Math.abs(n.getY(i))
    if (ny > 0.5) uv.setXY(i, p.getX(i) / tile, p.getZ(i) / tile)
    else if (nx > 0.5) uv.setXY(i, p.getZ(i) / tile, p.getY(i) / tile)
    else uv.setXY(i, p.getX(i) / tile, p.getY(i) / tile)
  }
  return geo
}

function add(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new Mesh(geo, mat)
  m.position.set(x, y, z)
  parent.add(m)
  return m
}

// A deck slab whose top sits at TOP, spanning local x0..x1, z0..z1.
function slab(parent, mat, x0, x1, z0, z1, thickness = D.deckThickness, top = TOP) {
  const geo = new BoxGeometry(x1 - x0, thickness, z1 - z0).translate((x0 + x1) / 2, top - thickness / 2, (z0 + z1) / 2)
  return add(parent, metreUV(geo), mat)
}

// Dock-local -> world for colliders. rotation.y = a maps (x, z) to (x cos a + z sin a, -x sin a + z cos a).
function frame(a) {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return (x, z) => [x * c + z * s, -x * s + z * c]
}
const yawQuat = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
// Yaw, then pitch about the local X axis (positive = rising toward local +Z).
const _q = new Quaternion()
const _e = new Euler(0, 0, 0, 'YXZ')
const tiltQuat = (yaw, pitch) => {
  _q.setFromEuler(_e.set(-pitch, yaw, 0, 'YXZ'))
  return { x: _q.x, y: _q.y, z: _q.z, w: _q.w }
}

// Colliders made while `sink` is set are collected so a rebuilt piece (the floors) can remove them.
let sink = null
function fixed(shape, pos, rot, opts) {
  const c = addFixed(shape, pos, rot, opts)
  sink?.push(c)
  return c
}

// --- Shared materials and geometries -----------------------------------------------------

function makeKit() {
  const deck = paintStudDeck(512, 8, 77, { wood: C.wood })
  const map = toTexture(deck.color, { srgb: true })
  const normalMap = toTexture(deck.normal)
  const deckMat = std('#ffffff', { map, normalMap, normalScale: new Vector2(0.8, 0.8), roughness: 0.85 })
  const padMat = std(C.woodDark, { map, normalMap, normalScale: new Vector2(0.8, 0.8), roughness: 0.85 })

  const matTex = new CanvasTexture(paintFishingMat(document.createElement('canvas'), { color: C.mat }))
  matTex.colorSpace = SRGBColorSpace
  matTex.anisotropy = 8
  fontReady.then(() => {
    paintFishingMat(matTex.image, { color: C.mat })
    matTex.needsUpdate = true
  })

  const S = D.stands
  return {
    deck: deckMat,
    pad: padMat,
    post: std(C.post, { roughness: 0.8 }),
    rail: std(C.rail, { roughness: 0.5 }),
    standTop: std(C.standTop, { roughness: 0.55 }),
    standRim: std(C.standRim, { roughness: 0.6 }),
    standBand: std(C.standBand, { roughness: 0.45 }),
    archWood: std(C.archWood, { roughness: 0.8 }),
    archTrim: std(C.archTrim, { roughness: 0.75 }),
    ice: std(C.ice, { roughness: 0.18, emissive: '#2a77b0', emissiveIntensity: 0.18 }),
    iceLight: std(C.iceLight, { roughness: 0.18, emissive: '#3a8cc4', emissiveIntensity: 0.14 }),
    snow: std(C.snow, { roughness: 0.95 }),
    floe: std(C.floe, { roughness: 0.6 }),
    holeWater: std(C.holeWater, { roughness: 0.08 }),
    holeRim: neon(C.holeRim, 1.6),
    flag: std(C.flag, { roughness: 0.6 }),
    pine: std(C.pine, { roughness: 0.85, flatShading: true }),
    rock: std(C.rock, { roughness: 0.9, flatShading: true }),
    trunk: std('#6b4a32', { roughness: 0.9 }),
    star: neon('#ffd84a', 2),
    fishingMat: new MeshBasicMaterial({ map: matTex }), // unlit: reads bright in any weather, like the reference
    // geometries (shared; bake copies them)
    postGeo: new BoxGeometry(F.post, F.height, F.post).translate(0, F.height / 2, 0),
    standBase: new CylinderGeometry(S.radius + 0.22, S.radius + 0.28, 0.12, 40).translate(0, 0.06, 0),
    standPlinth: new CylinderGeometry(S.radius + 0.02, S.radius + 0.08, 0.28, 40).translate(0, 0.26, 0),
    standBandGeo: new CylinderGeometry(S.radius - 0.14, S.radius - 0.14, 0.6, 40).translate(0, 0.7, 0),
    standLip: new CylinderGeometry(S.radius + 0.04, S.radius - 0.02, 0.12, 40).translate(0, 1.06, 0),
    standTopGeo: new CylinderGeometry(S.radius, S.radius + 0.04, 0.26, 40).translate(0, 1.25, 0),
    bollard: new CylinderGeometry(0.5, 0.55, 1.6, 12).translate(0, 0.8, 0),
    bollardCap: new SphereGeometry(0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.6, 0),
    piling: new CylinderGeometry(0.32, 0.32, D.pilingDepth, 8),
  }
}

// --- Pieces ---------------------------------------------------------------------------------

// Fence from local (x1, z1) to (x2, z2) standing on y1 at the start and y2 at the end (a
// stair rail slopes): dark posts every ~3 m, two white rails, one collider.
function fence(g, kit, toWorld, a, x1, z1, x2, z2, y1 = TOP, y2 = y1) {
  const dx = x2 - x1
  const dz = z2 - z1
  const dy = y2 - y1
  const flat = Math.hypot(dx, dz)
  const len = Math.hypot(flat, dy)
  const n = Math.max(1, Math.round(flat / F.postSpacing))
  for (let i = 0; i <= n; i++) add(g, kit.postGeo, kit.post, x1 + (dx * i) / n, y1 + (dy * i) / n, z1 + (dz * i) / n)
  const yaw = Math.atan2(dx, dz)
  const pitch = Math.atan2(dy, flat)
  const ym = (y1 + y2) / 2
  for (const h of F.rails) {
    const rail = add(g, new BoxGeometry(F.rail, F.rail, len), kit.rail, (x1 + x2) / 2, ym + h, (z1 + z2) / 2)
    rail.rotation.set(-pitch, yaw, 0, 'YXZ')
  }
  const [wx, wz] = toWorld((x1 + x2) / 2, (z1 + z2) / 2)
  fixed(RAPIER.ColliderDesc.cuboid(0.2, F.height / 2 + 0.4, len / 2), { x: wx, y: ym + F.height / 2 + 0.4, z: wz }, tiltQuat(a + yaw, pitch))
}

function box(g, mat, w, h, d, x, y, z) {
  return add(g, new BoxGeometry(w, h, d), mat, x, y, z)
}

// Solid local box (collider only).
function solid(toWorld, a, hx, hy, hz, x, y, z) {
  const [wx, wz] = toWorld(x, z)
  fixed(RAPIER.ColliderDesc.cuboid(hx, hy, hz), { x: wx, y, z: wz }, yawQuat(a))
}
function solidCylinder(toWorld, r, h, x, y, z) {
  const [wx, wz] = toWorld(x, z)
  fixed(RAPIER.ColliderDesc.cylinder(h / 2, r), { x: wx, y: y + h / 2, z: wz })
}

// Display stand: thin base ring, plinth, navy band, rim and a flat top, on a dark pad.
function stand(g, kit, toWorld, x, z, base = TOP) {
  const S = D.stands
  slab(g, kit.pad, x - S.pad / 2, x + S.pad / 2, z - S.pad / 2, z + S.pad / 2, 0.2, base + 0.06)
  const y = base + 0.06
  add(g, kit.standBase, kit.standTop, x, y, z)
  add(g, kit.standPlinth, kit.standRim, x, y, z)
  add(g, kit.standBandGeo, kit.standBand, x, y, z)
  add(g, kit.standLip, kit.standRim, x, y, z)
  add(g, kit.standTopGeo, kit.standTop, x, y, z)
  solidCylinder(toWorld, S.radius + 0.05, 1.38, x, y, z)
}

// Wooden name arch over the gangway, with the name board on both faces.
function nameArch(g, kit, toWorld, a, sign) {
  const z = D.archZ
  const px = D.walkWidth / 2 + 0.35
  const h = 5.6
  for (const sx of [-1, 1]) {
    box(g, kit.archWood, 0.8, h, 0.8, sx * px, TOP + h / 2, z)
    box(g, kit.archTrim, 1.05, 0.35, 1.05, sx * px, TOP + 0.18, z) // foot
    solid(toWorld, a, 0.4, h / 2, 0.4, sx * px, TOP + h / 2, z)
  }
  box(g, kit.archWood, px * 2 + 2.2, 0.7, 1.0, 0, TOP + h - 0.05, z)
  box(g, kit.archTrim, px * 2 + 2.6, 0.28, 1.2, 0, TOP + h + 0.42, z)
  // The board hangs under the beam: a box in the accent colour, the painted face on both sides.
  const bw = px * 2 - 0.4
  const bh = (bw * 176) / 640
  const by = TOP + h - 0.45 - bh / 2
  box(g, sign.edge, bw + 0.2, bh + 0.2, 0.3, 0, by, z)
  const face = new PlaneGeometry(bw, bh)
  add(g, face, sign.mat, 0, by, z + 0.16) // toward the sea
  add(g, face.clone().rotateY(Math.PI), sign.mat, 0, by, z - 0.16) // toward the plaza
}

// Semicircular arch of ice blocks standing just inside the dock, snow heaped at its feet.
function iceArch(g, kit, toWorld, a) {
  const { radius: R, legHeight: L, blocks: N, depth } = D.iceArch
  const z = D.bodyStart + 0.9
  const arc = (Math.PI * R) / N
  for (let i = 0; i < N; i++) {
    const t = (Math.PI * (i + 0.5)) / N
    const b = box(g, i % 2 ? kit.iceLight : kit.ice, 1.5, arc * 1.02, depth, Math.cos(t) * R, TOP + L + Math.sin(t) * R, z)
    b.rotation.z = t
  }
  for (const sx of [-1, 1]) {
    box(g, kit.iceLight, 1.5, L, depth, sx * R, TOP + L / 2, z)
    solid(toWorld, a, 0.75, (L + 1.2) / 2, depth / 2, sx * R, TOP + (L + 1.2) / 2, z)
    const heap = add(g, new SphereGeometry(1, 12, 8), kit.snow, sx * (R + 0.9), TOP, z + 0.3)
    heap.scale.set(1.3, 0.75, 1.5)
  }
}

// The plot upgrade board in the far corner of a dock.
function upgradeBoard(g, kit, boardMat) {
  const U = D.upgrade
  const s = new Group()
  s.position.set(U.x, TOP, BODY_END - U.back)
  s.rotation.y = U.yaw
  const w = 6.4
  const hgt = (w * 320) / 512
  const y = 2.7
  for (const sx of [-1, 1]) box(s, kit.archWood, 0.45, y + hgt / 2 + 0.5, 0.45, sx * (w / 2 + 0.15), (y + hgt / 2 + 0.5) / 2, 0)
  box(s, kit.archWood, w + 1.1, 0.35, 0.55, 0, y + hgt / 2 + 0.4, 0)
  box(s, kit.archTrim, w + 0.2, hgt + 0.2, 0.2, 0, y, 0.02)
  add(s, new PlaneGeometry(w, hgt).rotateY(Math.PI), boardMat, 0, y, -0.1) // faces the plaza
  g.add(s)
}

// Ice hole out on the frozen sea: a floe, a glowing ring around dark water, snow lumps and a flag.
function iceHole(g, kit, rand) {
  const H = D.iceHole
  const x = H.x
  const z = BODY_END + H.beyond
  const y = WATER.level + 0.32
  const floe = add(g, new CylinderGeometry(H.radius + 2.2, H.radius + 2.6, 0.5, 14), kit.floe, x, y - 0.25, z)
  floe.scale.set(1, 1, 0.82)
  add(g, new CircleGeometry(H.radius, 32).rotateX(-Math.PI / 2), kit.holeWater, x, y + 0.02, z)
  add(g, new TorusGeometry(H.radius, 0.26, 8, 40).rotateX(Math.PI / 2), kit.holeRim, x, y + 0.08, z)
  const lump = new DodecahedronGeometry(0.5, 0)
  for (let i = 0; i < 9; i++) {
    const t = (i / 9) * Math.PI * 2 + rand() * 0.4
    const r = H.radius + 0.9 + rand() * 0.9
    const m = add(g, lump, kit.snow, x + Math.cos(t) * r, y + 0.1, z + Math.sin(t) * r * 0.82)
    const s = 0.6 + rand() * 0.8
    m.scale.set(s, s * 0.6, s)
    m.rotation.set(rand() * 3, rand() * 3, 0)
  }
  // Flag on the rim.
  add(g, new CylinderGeometry(0.06, 0.06, 2.6, 6).translate(0, 1.3, 0), kit.post, x + 0.6, y, z + 0.3)
  const flag = add(g, new BoxGeometry(1.3, 0.75, 0.05).translate(0.65, 0, 0), kit.flag, x + 0.6, y + 2.2, z + 0.3)
  flag.rotation.y = 0.3
  return new Vector3(x, y, z)
}

// One dock, built in its own frame. Returns what its floors need: the frame and the accent.
function buildDock(root, kit, labels, spots, i, sign, board, rand) {
  const a = Math.PI + (i * Math.PI * 2) / D.count // dock 0 points to -Z
  const g = new Group()
  g.rotation.y = a
  root.add(g)
  const toWorld = frame(a)
  const W = D.walkWidth / 2
  const B = D.width / 2
  const edge = D.hubRadius * Math.tan(Math.PI / D.count) // half an octagon edge

  // Decks: gangway + body (one collider each).
  slab(g, kit.deck, -W, W, D.hubRadius - 0.5, D.bodyStart + 0.5)
  slab(g, kit.deck, -B, B, D.bodyStart, BODY_END)
  const gz = (D.hubRadius + D.bodyStart) / 2
  solid(toWorld, a, W, D.deckThickness / 2, (D.bodyStart - D.hubRadius) / 2 + 0.5, 0, TOP - D.deckThickness / 2, gz)
  solid(toWorld, a, B, D.deckThickness / 2, D.length / 2, 0, TOP - D.deckThickness / 2, (D.bodyStart + BODY_END) / 2)

  // Pilings under the decks.
  const pileY = TOP - D.deckThickness - D.pilingDepth / 2 + 0.05
  for (let z = D.bodyStart + 1; z <= BODY_END - 0.5; z += 7.5) for (const x of [-B + 0.5, B - 0.5]) add(g, kit.piling, kit.post, x, pileY, z)
  for (const x of [-B + 0.5, B - 0.5, -W + 0.4, W - 0.4]) add(g, kit.piling, kit.post, x, pileY, BODY_END - 0.5)
  for (const x of [-W + 0.4, W - 0.4]) add(g, kit.piling, kit.post, x, pileY, gz)

  // Fences: plaza edge either side of the gangway, the gangway, and around the dock.
  const fi = 0.2 // inset from deck edges
  fence(g, kit, toWorld, a, -edge + 0.3, D.hubRadius - fi, -W, D.hubRadius - fi)
  fence(g, kit, toWorld, a, W, D.hubRadius - fi, edge - 0.3, D.hubRadius - fi)
  for (const sx of [-1, 1]) {
    fence(g, kit, toWorld, a, sx * (W - fi), D.hubRadius, sx * (W - fi), D.bodyStart + fi)
    fence(g, kit, toWorld, a, sx * W, D.bodyStart + fi, sx * (B - fi), D.bodyStart + fi)
    if (sx === flightSide(1)) {
      // The first stair flight leaves from here: the gap is fenced by the floors while there are none.
      const [g0, g1] = landingZ(0)
      fence(g, kit, toWorld, a, sx * (B - fi), D.bodyStart + fi, sx * (B - fi), g0)
      fence(g, kit, toWorld, a, sx * (B - fi), g1, sx * (B - fi), BODY_END - fi)
    } else fence(g, kit, toWorld, a, sx * (B - fi), D.bodyStart + fi, sx * (B - fi), BODY_END - fi)
  }
  fence(g, kit, toWorld, a, -(B - fi), BODY_END - fi, B - fi, BODY_END - fi)

  // Corner bollards.
  for (const [x, z] of [[-B + 0.4, D.bodyStart + 0.4], [B - 0.4, D.bodyStart + 0.4], [-B + 0.4, BODY_END - 0.4], [B - 0.4, BODY_END - 0.4]]) {
    add(g, kit.bollard, kit.post, x, TOP, z)
    add(g, kit.bollardCap, kit.post, x, TOP, z)
    solidCylinder(toWorld, 0.55, 2.1, x, TOP, z)
  }

  // Stands: a row of four on each side of the path.
  const S = D.stands
  for (let k = 0; k < S.perSide; k++) {
    const z = D.bodyStart + S.first + k * S.spacing
    stand(g, kit, toWorld, -S.offsetX, z)
    stand(g, kit, toWorld, S.offsetX, z)
  }

  nameArch(g, kit, toWorld, a, sign)
  iceArch(g, kit, toWorld, a)

  // Fishing spot mat at the end of the path, the upgrade board in the corner.
  const fs = D.fishingSpot
  const matGeo = new PlaneGeometry(fs.w, fs.l).rotateX(-Math.PI / 2).rotateY(Math.PI) // reads from the plaza side
  add(g, matGeo, kit.fishingMat, 0, TOP + 0.03, BODY_END - 0.9 - fs.l / 2)
  upgradeBoard(g, kit, board.mat)

  const hole = iceHole(g, kit, rand)
  g.updateMatrixWorld(true)
  const holeWorld = g.localToWorld(hole.clone())
  const matZ = BODY_END - 0.9 - fs.l / 2
  spots.push({
    index: i,
    yaw: a, // dock-local +Z (out to sea) in world yaw terms
    hole: holeWorld,
    holeRadius: D.iceHole.radius,
    mat: g.localToWorld(new Vector3(0, TOP, matZ)),
    // World (x, z) -> position on the mat in its own frame: |u| <= w/2, |v| <= l/2 means on it.
    onMat(x, z, margin = 0) {
      const dx = x - this.mat.x
      const dz = z - this.mat.z
      const c = Math.cos(a)
      const s = Math.sin(a)
      const u = dx * c - dz * s
      const v = dx * s + dz * c
      return Math.abs(u) <= fs.w / 2 + margin && Math.abs(v) <= fs.l / 2 + margin
    },
  })
  labels.push(g.localToWorld(hole.add(new Vector3(0, 4.2, 0))))
  const U = D.upgrade
  return { a, toWorld, board: g.localToWorld(new Vector3(U.x - 1.2, TOP, BODY_END - U.back - 2.2)) }
}

// --- Floors ---------------------------------------------------------------------------------
// Floor 1 is the dock itself; floor f >= 2 is a deck at (f - 1) * height. Flight k climbs from
// floor k to floor k + 1 on the side flightSide(k), from its bottom landing (between stands 1
// and 2) to its top landing (between stands 3 and 4), so every flight lands on the far side
// from the next one and no flight runs under another closer than two floors.
const FL = D.floors
const flightSide = (k) => (k % 2 ? 1 : -1)
const landingZ = (which) => {
  const c = D.bodyStart + FL.landings[which]
  return [c - FL.landing / 2, c + FL.landing / 2]
}

// Stand centres of one floor (dock-local x, z).
function standXZ() {
  const S = D.stands
  const out = []
  for (let k = 0; k < S.perSide; k++) {
    const z = D.bodyStart + S.first + k * S.spacing
    out.push([-S.offsetX, z], [S.offsetX, z])
  }
  return out
}

// One flight of stairs (k = 1 climbs from floor 1 to floor 2): landings, steps, rails, supports.
function stairFlight(g, kit, toWorld, a, k) {
  const s = flightSide(k)
  const B = D.width / 2
  const SW = FL.stairWidth
  const xi = s * B // inner edge (the dock's side)
  const xo = s * (B + SW) // outer edge
  const [lx0, lx1] = [Math.min(xi, xo), Math.max(xi, xo)]
  const yb = (k - 1) * FL.height
  const yt = k * FL.height
  const [b0, b1] = landingZ(0)
  const [t0, t1] = landingZ(1)
  const T = FL.thickness

  // Landings (the ground one is as thick as the dock).
  const bt = k === 1 ? D.deckThickness : T
  slab(g, kit.deck, lx0, lx1, b0, b1, bt, yb)
  slab(g, kit.deck, lx0, lx1, t0, t1, T, yt)
  solid(toWorld, a, SW / 2, bt / 2, FL.landing / 2, s * (B + SW / 2), yb - bt / 2, (b0 + b1) / 2)
  solid(toWorld, a, SW / 2, T / 2, FL.landing / 2, s * (B + SW / 2), yt - T / 2, (t0 + t1) / 2)

  // Steps: each tread's top sits on the line from (b1, yb) to (t0, yt), which is the ramp collider.
  const run = t0 - b1
  const n = Math.round(FL.height / 0.32)
  const rise = FL.height / n
  const depth = run / n
  const tread = new BoxGeometry(SW - 0.3, 0.22, depth + 0.06)
  for (let i = 0; i < n; i++) add(g, tread, kit.deck, s * (B + SW / 2), yb + (i + 0.5) * rise - 0.11, b1 + (i + 0.5) * depth)
  const pitch = Math.atan2(FL.height, run)
  const len = Math.hypot(run, FL.height)
  for (const x of [xi + s * 0.2, xo - s * 0.2]) {
    const stringer = add(g, new BoxGeometry(0.3, 0.5, len), kit.archWood, x, (yb + yt) / 2 - 0.35, (b1 + t0) / 2)
    stringer.rotation.set(-pitch, 0, 0, 'YXZ')
  }
  // Ramp: a 0.5 m slab whose top face runs through both landing edges (centre pushed down its normal).
  const [rx, rz] = toWorld(s * (B + SW / 2), (b1 + t0) / 2 + 0.25 * Math.sin(pitch))
  fixed(RAPIER.ColliderDesc.cuboid(SW / 2, 0.25, len / 2 + 0.1), { x: rx, y: (yb + yt) / 2 - 0.25 * Math.cos(pitch), z: rz }, tiltQuat(a, pitch))

  // Rails: the outer one runs along both landings and the flight; the inner one only beside the flight.
  const ri = xi + s * 0.15
  const ro = xo - s * 0.15
  fence(g, kit, toWorld, a, ro, b0, ro, b1, yb)
  fence(g, kit, toWorld, a, ro, b1, ro, t0, yb, yt)
  fence(g, kit, toWorld, a, ro, t0, ro, t1, yt)
  fence(g, kit, toWorld, a, ri, b1, ri, t0, yb, yt)
  fence(g, kit, toWorld, a, xi, b0 + 0.15, ro, b0 + 0.15, yb) // landing ends
  fence(g, kit, toWorld, a, xi, t1 - 0.15, ro, t1 - 0.15, yt)

  // Posts from the sea up to the landings' outer corners (decoration only).
  const bottom = WATER.level - 1
  for (const [z, y] of [[b0 + 0.2, yb - bt], [b1 - 0.2, yb - bt], [t0 + 0.2, yt - T], [t1 - 0.2, yt - T]]) {
    if (y - bottom < 0.5) continue
    add(g, new BoxGeometry(0.4, y - bottom, 0.4), kit.post, xo - s * 0.2, (y + bottom) / 2, z)
  }
}

// Floor f (>= 2) of `count`: deck, accent band, support columns from the floor below, fences
// with gaps for the stair landings, and the 2 x 4 stands.
function upperFloor(g, kit, toWorld, a, f, count, accentMat) {
  const B = D.width / 2
  const T = FL.thickness
  const y = (f - 1) * FL.height
  const z0 = D.bodyStart + FL.start
  const z1 = D.bodyStart + FL.end
  slab(g, kit.deck, -B, B, z0, z1, T, y)
  solid(toWorld, a, B, T / 2, (z1 - z0) / 2, 0, y - T / 2, (z0 + z1) / 2)
  slab(g, accentMat, -B - 0.08, B + 0.08, z0 - 0.08, z1 + 0.08, FL.fascia, y - T + 0.1)

  // Columns from the floor below.
  const below = f === 2 ? TOP : y - FL.height
  const h = y - T - below
  for (const sx of [-1, 1]) {
    for (const cz of FL.columns) {
      const x = sx * (B - 0.35)
      const z = D.bodyStart + cz
      box(g, kit.archWood, 0.6, h, 0.6, x, below + h / 2, z)
      solid(toWorld, a, 0.3, h / 2, 0.3, x, below + h / 2, z)
    }
  }

  // Fences: front and back whole; the sides open where a landing meets the deck.
  const fi = 0.2
  fence(g, kit, toWorld, a, -(B - fi), z0 + fi, B - fi, z0 + fi, y)
  fence(g, kit, toWorld, a, -(B - fi), z1 - fi, B - fi, z1 - fi, y)
  for (const sx of [-1, 1]) {
    const x = sx * (B - fi)
    let gap = null
    if (sx === flightSide(f - 1)) gap = landingZ(1) // arrival from the floor below
    else if (f < count && sx === flightSide(f)) gap = landingZ(0) // the flight up to the next floor
    if (!gap) fence(g, kit, toWorld, a, x, z0 + fi, x, z1 - fi, y)
    else {
      fence(g, kit, toWorld, a, x, z0 + fi, x, gap[0], y)
      fence(g, kit, toWorld, a, x, gap[1], x, z1 - fi, y)
    }
  }

  for (const [x, z] of standXZ()) stand(g, kit, toWorld, x, z, y)
}

// Builds floors 2..count of one dock (and the gate over the stair gap while there are none).
// Returns { group, colliders } so they can be torn down.
function buildFloors(scene, kit, dock, count) {
  const g = new Group()
  g.rotation.y = dock.a
  const colliders = []
  sink = colliders
  try {
    const B = D.width / 2
    if (count < 2) {
      const [g0, g1] = landingZ(0)
      const x = flightSide(1) * (B - 0.2)
      fence(g, kit, dock.toWorld, dock.a, x, g0, x, g1)
    }
    for (let f = 2; f <= count; f++) {
      upperFloor(g, kit, dock.toWorld, dock.a, f, count, dock.accentMat)
      stairFlight(g, kit, dock.toWorld, dock.a, f - 1)
    }
  } finally {
    sink = null
  }
  const root = new Group() // bake() keeps its root's frame: bake from an untransformed parent
  root.add(g)
  const baked = bake(root, true)
  baked.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true
  })
  baked.matrixAutoUpdate = false
  scene.add(baked) // (g's own geometries are mostly the kit's shared ones: never disposed)
  return { group: baked, colliders }
}

function disposeFloors(scene, built) {
  if (!built) return
  scene.remove(built.group)
  built.group.traverse((o) => o.isMesh && o.geometry.dispose())
  built.colliders.forEach(removeFixed)
}

// The plaza: an octagon of deck, a snowy circle and a decorated pine.
function buildPlaza(root, kit) {
  const R = D.hubRadius / Math.cos(Math.PI / D.count) // circumradius
  const t = D.deckThickness
  const geo = new CylinderGeometry(R, R, t, D.count).rotateY(Math.PI / D.count).translate(0, TOP - t / 2, 0)
  add(root, metreUV(geo), kit.deck)
  const hull = []
  for (let i = 0; i < D.count; i++) {
    const ang = (i * Math.PI * 2) / D.count + Math.PI / D.count
    const x = Math.sin(ang) * R
    const z = Math.cos(ang) * R
    hull.push(x, TOP, z, x, TOP - t, z)
  }
  fixed(RAPIER.ColliderDesc.convexHull(new Float32Array(hull)), { x: 0, y: 0, z: 0 }, null, { friction: 0.9 })

  // Pilings round the rim.
  for (let i = 0; i < D.count; i++) {
    const ang = (i * Math.PI * 2) / D.count + Math.PI / D.count
    add(root, kit.piling, kit.post, Math.sin(ang) * (R - 0.6), TOP - t - D.pilingDepth / 2 + 0.05, Math.cos(ang) * (R - 0.6))
  }

  // Snowy circle with a soft rim (walkable: under the autostep height).
  const sr = D.snowRadius
  add(root, new CylinderGeometry(sr, sr + 0.5, 0.25, 48).translate(0, 0.125, 0), kit.snow)
  fixed(RAPIER.ColliderDesc.cylinder(0.125, sr + 0.25), { x: 0, y: 0.125, z: 0 })

  // The pine: trunk, three tiers, snow caps, a glowing star.
  add(root, new CylinderGeometry(0.45, 0.6, 2, 8).translate(0, 1.25, 0), kit.trunk)
  const tiers = [[3.6, 3.2, 2.4], [2.8, 2.8, 4.3], [1.9, 2.4, 6.0]]
  for (const [r, h, y] of tiers) {
    add(root, new ConeGeometry(r, h, 9).translate(0, y + h / 2, 0), kit.pine)
    add(root, new ConeGeometry(r * 0.45, h * 0.42, 9).translate(0, y + h - h * 0.21 + 0.02, 0), kit.snow)
  }
  add(root, new DodecahedronGeometry(0.45, 0), kit.star, 0, 8.75, 0)
  fixed(RAPIER.ColliderDesc.cylinder(4, 1.2), { x: 0, y: 4, z: 0 })
}

// Snowy islets with pines between the docks, far out on the ice.
function buildIslets(root, kit) {
  const I = D.islets
  const rand = mulberry32(I.seed)
  const rockGeo = new CylinderGeometry(1, 1.25, 1, 7)
  const capGeo = new CylinderGeometry(1.02, 1, 0.3, 7)
  const coneGeo = new ConeGeometry(1, 1, 7)
  for (let i = 0; i < I.count; i++) {
    const ang = Math.PI + Math.PI / D.count + ((i * D.count) / I.count) * ((Math.PI * 2) / D.count) + (rand() - 0.5) * 0.3
    const r = I.minR + rand() * (I.maxR - I.minR)
    const x = Math.sin(ang) * r
    const z = Math.cos(ang) * r
    const s = 5 + rand() * 4
    const rock = add(root, rockGeo, kit.rock, x, WATER.level + 1.1, z)
    rock.scale.set(s, 3.4, s * 0.8)
    const cap = add(root, capGeo, kit.snow, x, WATER.level + 2.85, z)
    cap.scale.set(s, 1, s * 0.8)
    for (let k = 0; k < 2; k++) {
      const tx = x + (rand() - 0.5) * s
      const tz = z + (rand() - 0.5) * s * 0.6
      const h = 5 + rand() * 4
      const base = WATER.level + 3
      const c1 = add(root, coneGeo, kit.pine, tx, base + h * 0.35, tz)
      c1.scale.set(h * 0.32, h * 0.7, h * 0.32)
      const c2 = add(root, coneGeo, kit.snow, tx, base + h * 0.78, tz)
      c2.scale.set(h * 0.16, h * 0.3, h * 0.16)
    }
  }
}

// Builds the plaza and all docks (meshes + colliders). Returns:
//   setOwner(i, name)    repaint a dock's name board (null = open dock)
//   setFloors(i, count)  rebuild dock i with `count` floors (1 = just the dock)
//   setBoard(i, info)    repaint dock i's upgrade board: { floor, slots, price, note } or { maxed: true }
//   boards[i]            world point in front of dock i's upgrade board (the buy prompt's anchor)
//   stands(i)            world positions of every stand top on dock i, floor by floor
export function buildDocks(scene) {
  const kit = makeKit()
  const root = new Group()
  const rand = mulberry32(919)
  const labels = []
  const spots = [] // per dock: its fishing mat and ice hole (fishing/)
  const signs = []
  const boards = []
  const docks = []
  for (let i = 0; i < D.count; i++) {
    const accent = D.accents[i % D.accents.length]
    const canvas = paintDockSign(document.createElement('canvas'), { owner: null, accent, openText: D.openText })
    const tex = new CanvasTexture(canvas)
    tex.colorSpace = SRGBColorSpace
    tex.anisotropy = 4
    const sign = { canvas, tex, accent, owner: null, mat: std('#ffffff', { map: tex, roughness: 0.7 }), edge: std(accent, { roughness: 0.7 }) }
    signs.push(sign)
    const bc = paintUpgradeSign(document.createElement('canvas'), {})
    const btex = new CanvasTexture(bc)
    btex.colorSpace = SRGBColorSpace
    btex.anisotropy = 4
    const board = { canvas: bc, tex: btex, info: {}, mat: std('#ffffff', { map: btex, roughness: 0.8 }) }
    boards.push(board)
    const dock = buildDock(root, kit, labels, spots, i, sign, board, rand)
    docks.push({ ...dock, accentMat: std(accent, { roughness: 0.6 }), floors: 0, built: null })
  }
  buildPlaza(root, kit)
  buildIslets(root, kit)

  // One mesh per material for the whole lobby.
  const baked = bake(root, true)
  baked.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true
  })
  baked.matrixAutoUpdate = false
  scene.add(baked)

  // "ICE HOLE" labels float over each hole (sprites, not baked).
  labels.forEach((p, i) => {
    const l = label('ICE HOLE', 1.3, { color: '#bfeaff', outline: '#1d5f9e' })
    spots[i].label = l // fishing hides it while a catch comes up
    l.position.copy(p)
    l.renderOrder = 2 // after the see-through sea, which would otherwise sort over it
    scene.add(l)
  })

  const paint = (s) => {
    paintDockSign(s.canvas, { owner: s.owner, accent: s.accent, openText: D.openText })
    s.tex.needsUpdate = true
  }
  const paintBoard = (b) => {
    paintUpgradeSign(b.canvas, b.info)
    b.tex.needsUpdate = true
  }
  fontReady.then(() => {
    signs.forEach(paint)
    boards.forEach(paintBoard)
  })

  const setFloors = (i, count) => {
    const d = docks[i]
    count = Math.max(1, Math.min(FL.upgrades.length + 1, Math.floor(count) || 1))
    if (!d || d.floors === count) return
    disposeFloors(scene, d.built)
    d.built = buildFloors(scene, kit, d, count)
    d.floors = count
  }
  for (let i = 0; i < D.count; i++) setFloors(i, 1) // the stair gaps start fenced

  return {
    spots,
    boards: docks.map((d) => d.board),
    setFloors,
    setBoard(i, info) {
      const b = boards[i]
      if (!b) return
      b.info = info
      paintBoard(b)
    },
    stands(i) {
      const d = docks[i]
      if (!d) return []
      const out = []
      for (let f = 1; f <= d.floors; f++) {
        const y = (f - 1) * FL.height + 0.06 + 1.38
        for (const [x, z] of standXZ()) {
          const [wx, wz] = d.toWorld(x, z)
          out.push(new Vector3(wx, y, wz))
        }
      }
      return out
    },
    setOwner(i, name) {
      const s = signs[i]
      if (!s || s.owner === (name || null)) return
      s.owner = name || null
      paint(s)
    },
  }
}
