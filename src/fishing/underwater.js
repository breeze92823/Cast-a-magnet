import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  RingGeometry,
  SRGBColorSpace,
} from 'three'
import { FISHING, UPGRADES } from '../config.js'
import { mulberry32, paintRock, toTexture } from '../textures.js'

// The dive: a deep icy shaft under the ice hole, lit by god rays from the hole
// above, with a pale seabed, dark rocks and glowing blue crystals at the bottom,
// and rows of luck gates (green = +luck, red = -luck) the magnet falls through.
// Built once, hidden except while diving, moved under whichever hole was used.
// Coordinates: local x/z are world-aligned; y is world height.

const DV = FISHING.dive

function gradientTexture(stops, w = 4, h = 128) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  const g = ctx.createLinearGradient(0, 0, 0, h)
  for (const [t, col] of stops) g.addColorStop(t, col)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

function paintGateLabel(text, good) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const ctx = c.getContext('2d')
  ctx.font = '700 170px Fredoka, "Arial Black", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 26
  ctx.strokeStyle = good ? '#0d5a2c' : '#6e0f1c'
  ctx.strokeText(text, 256, 136)
  ctx.fillStyle = '#ffffff'
  ctx.fillText(text, 256, 136)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  return t
}

export function createUnderwater(scene) {
  const root = new Group()
  root.visible = false
  scene.add(root)
  const deepest = UPGRADES.rope.values[UPGRADES.rope.values.length - 1] // the shaft is built this deep
  let maxDepth = FISHING.magnet.maxDepth // this dive's (setDepth: the Rope Length upgrade)
  const top = DV.top
  let floorY = top - deepest - 0.6
  const R = DV.radius
  const height = top + 10 - floorY

  // --- Walls: a funnel of dark-blue rock, lighter toward the top -------------------
  const rockPaint = paintRock(256)
  const rock = toTexture(rockPaint.color, { srgb: true })
  rock.repeat.set(6, 4)
  const rockNormal = toTexture(rockPaint.normal)
  rockNormal.repeat.set(6, 4)
  const wallMat = new MeshStandardMaterial({ color: '#7fb0ee', map: rock, normalMap: rockNormal, roughness: 0.95, side: BackSide, emissive: '#0d2a55', emissiveIntensity: 0.6 })
  // The bed (floor, rocks, crystals) sits in its own group so it can rise to the rope's length.
  const bed = new Group()
  root.add(bed)
  const walls = new Mesh(new CylinderGeometry(R * 1.25, R, height, 28, 1, true), wallMat)
  walls.position.y = floorY + height / 2
  root.add(walls)

  // Ice ceiling with the bright hole in it.
  const ceilY = top + 9
  const ceiling = new Mesh(new RingGeometry(3, R * 1.3, 40).rotateX(Math.PI / 2), new MeshStandardMaterial({ color: '#a9dcff', roughness: 0.2, emissive: '#4fa6e8', emissiveIntensity: 0.7, side: DoubleSide }))
  ceiling.position.y = ceilY
  root.add(ceiling)
  const holeLight = new Mesh(new CircleGeometry(3, 32).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: '#eaf8ff', side: DoubleSide }))
  holeLight.position.y = ceilY + 0.02
  root.add(holeLight)

  // Seabed: pale sand.
  const floor = new Mesh(new CircleGeometry(R * 1.05, 40).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: '#b8d2ea', roughness: 1, emissive: '#2a4f80', emissiveIntensity: 0.35 }))
  floor.position.y = floorY
  bed.add(floor)

  // Rocks and crystal clusters on the bed and up the walls.
  const rand = mulberry32(4242)
  const rockMat = new MeshStandardMaterial({ color: '#3d5a86', roughness: 0.9, flatShading: true })
  const rockGeo = new DodecahedronGeometry(1, 0)
  for (let i = 0; i < 46; i++) {
    const a = rand() * Math.PI * 2
    const r = 2.5 + rand() * (R - 3)
    const m = new Mesh(rockGeo, rockMat)
    const s = 0.4 + rand() * 1.4
    m.scale.set(s * (1 + rand()), s * 0.6, s)
    m.rotation.set(rand() * 3, rand() * 3, rand() * 3)
    m.position.set(Math.cos(a) * r, floorY + s * 0.15, Math.sin(a) * r)
    bed.add(m)
  }
  const crystalMat = new MeshStandardMaterial({ color: '#1e5fd0', roughness: 0.2, emissive: '#2f8cff', emissiveIntensity: 0.9, flatShading: true })
  const crystalGeo = new OctahedronGeometry(1, 0)
  const clusters = [[0, 0], [-8, 5], [9, -4], [6, 8], [-9, -7], [-14, 1], [14, 5]]
  for (const [cx, cz] of clusters) {
    for (let k = 0; k < 9; k++) {
      const m = new Mesh(crystalGeo, crystalMat)
      const s = 0.3 + rand() * 0.6
      m.scale.set(s * 0.6, s * (1.5 + rand() * 1.5), s * 0.6)
      m.rotation.set((rand() - 0.5) * 1.2, rand() * 3, (rand() - 0.5) * 1.2)
      m.position.set(cx + (rand() - 0.5) * 2.4, floorY + s * 0.8, cz + (rand() - 0.5) * 2.4)
      bed.add(m)
    }
  }
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2
    const y = floorY + 2 + rand() * (height - 8)
    const t = (y - floorY) / height
    const r = R + (R * 0.25) * t - 0.4
    const m = new Mesh(rockGeo, rockMat)
    const s = 1 + rand() * 2.5
    m.scale.set(s, s * 0.8, s)
    m.position.set(Math.cos(a) * r, y, Math.sin(a) * r)
    root.add(m)
  }

  // God rays: tall additive slabs fanning down from the hole.
  const rayTex = gradientTexture([[0, 'rgba(255,255,255,0.9)'], [0.6, 'rgba(255,255,255,0.25)'], [1, 'rgba(255,255,255,0)']])
  const rayMat = new MeshBasicMaterial({ map: rayTex, color: '#cfeaff', transparent: true, opacity: 0.22, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false })
  const rays = []
  for (let i = 0; i < 7; i++) {
    const len = 30 + rand() * 25
    const w = 1.2 + rand() * 2.5
    const ray = new Mesh(new PlaneGeometry(w, len).translate(0, -len / 2, 0), rayMat)
    ray.position.set((rand() - 0.5) * 4, ceilY, (rand() - 0.5) * 4)
    ray.rotation.set((rand() - 0.5) * 0.7, rand() * Math.PI, (rand() - 0.5) * 0.7)
    ray.userData.base = ray.rotation.clone()
    ray.userData.phase = rand() * 10
    rays.push(ray)
    root.add(ray)
  }

  // --- Gates ------------------------------------------------------------------------
  const gateGroup = new Group()
  root.add(gateGroup)
  const S = DV.gateSize
  const bar = 0.32
  const frameGeoH = new BoxGeometry(S + bar, bar, bar)
  const frameGeoV = new BoxGeometry(bar, bar, S + bar)
  const fillGeo = new PlaneGeometry(S, S).rotateX(-Math.PI / 2)
  const labelGeo = new PlaneGeometry(S * 0.95, S * 0.475).rotateX(-Math.PI / 2)
  const mats = {
    good: {
      frame: new MeshStandardMaterial({ color: '#2fd27c', roughness: 0.4, emissive: '#1fa860', emissiveIntensity: 0.55 }),
      fill: new MeshBasicMaterial({ color: '#46f0a0', transparent: true, opacity: 0.35, depthWrite: false, side: DoubleSide }),
    },
    bad: {
      frame: new MeshStandardMaterial({ color: '#d8394a', roughness: 0.4, emissive: '#a01a2a', emissiveIntensity: 0.55 }),
      fill: new MeshBasicMaterial({ color: '#ff5a6e', transparent: true, opacity: 0.35, depthWrite: false, side: DoubleSide }),
    },
  }
  let gates = []

  function makeGate(x, y, z, value) {
    const good = value > 0
    const m = good ? mats.good : mats.bad
    const g = new Group()
    g.position.set(x, y, z)
    for (const sz of [-1, 1]) {
      const h = new Mesh(frameGeoH, m.frame)
      h.position.z = (sz * S) / 2
      g.add(h)
      const v = new Mesh(frameGeoV, m.frame)
      v.position.x = (sz * S) / 2
      g.add(v)
    }
    const fill = new Mesh(fillGeo, m.fill.clone())
    g.add(fill)
    const text = `${good ? '+' : '-'}${Math.abs(value).toFixed(2)}`
    const tex = paintGateLabel(text, good)
    const lbl = new Mesh(labelGeo, new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }))
    lbl.position.y = 0.2
    lbl.renderOrder = 3
    g.add(lbl)
    gateGroup.add(g)
    return { group: g, fill, label: lbl, tex, x, y, z, value, text, passed: false, hit: false, fade: 0 }
  }

  function clearGates() {
    for (const g of gates) {
      g.tex.dispose()
      g.label.material.dispose()
      g.fill.material.dispose()
      gateGroup.remove(g.group)
    }
    gates = []
  }

  // New random gate rows for one dive.
  function layoutGates() {
    clearGates()
    const hw = DV.halfWidth
    const lim = hw - S / 2 + 0.6
    let depth = DV.firstGate
    let row = 0
    while (depth < maxDepth - 3) {
      const y = top - depth
      const deep = depth / maxDepth
      const range = (r) => r[0] + (r[1] - r[0]) * Math.min(1, Math.random() * (0.6 + deep * 0.8))
      const xs = []
      const count = Math.random() < 0.25 ? 3 : Math.random() < 0.15 ? 1 : 2
      for (let tries = 0; xs.length < count && tries < 40; tries++) {
        const x = (Math.random() * 2 - 1) * lim
        if (xs.every((o) => Math.abs(o - x) > S + 0.4)) xs.push(x)
      }
      // At least one green per row; the rest a coin flip.
      xs.forEach((x, i) => {
        const good = i === 0 ? true : i === 1 ? false : Math.random() < 0.5
        const v = good ? range(DV.good) : -range(DV.bad)
        gates.push(makeGate(x, y, (Math.random() - 0.5) * 1.2, Math.round(v * 100) / 100))
      })
      depth += DV.gateEvery * (0.85 + Math.random() * 0.3)
      row++
    }
    return gates
  }

  const builtFloor = floorY
  function setDepth(d) {
    maxDepth = Math.min(deepest, d)
    floorY = top - maxDepth - 0.6
    bed.position.y = floorY - builtFloor
  }
  setDepth(maxDepth)

  return {
    root,
    deepest,
    setDepth,
    get floorY() {
      return floorY
    },
    ceilY,
    get gates() {
      return gates
    },
    layoutGates,
    clearGates,
    // Place the shaft under the hole at (x, z) and show it.
    show(x, z) {
      root.position.set(x, 0, z)
      root.visible = true
    },
    hide() {
      root.visible = false
    },
    update(dt, time) {
      if (!root.visible) return
      for (const r of rays) {
        r.rotation.x = r.userData.base.x + Math.sin(time * 0.4 + r.userData.phase) * 0.06
        r.rotation.z = r.userData.base.z + Math.cos(time * 0.33 + r.userData.phase) * 0.06
      }
      rayMat.opacity = 0.18 + Math.sin(time * 0.8) * 0.04
      for (const g of gates) {
        // Gently bob; a passed gate bursts outward and fades.
        if (g.passed) {
          g.fade = Math.min(1, g.fade + dt * 2.2)
          const s = 1 + g.fade * (g.hit ? 0.7 : 0.15)
          g.group.scale.set(s, 1, s)
          const a = 1 - g.fade
          g.fill.material.opacity = (g.hit ? 0.8 : 0.35) * a
          g.label.material.opacity = a
          g.group.visible = a > 0.02
        } else {
          g.group.position.y = g.y + Math.sin(time * 1.6 + g.x) * 0.08
          g.fill.material.opacity = 0.3 + Math.sin(time * 3 + g.x * 2) * 0.06
        }
      }
    },
  }
}
