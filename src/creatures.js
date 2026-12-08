// Blocky procedural models for the pets, the crew, the eggs and the chests, all built from boxes
// and a few cones / spheres in the game's toy style, facing +Z with their base at y = 0.
// iconFor() renders any of them once into a data URL for the windows.
import {
  AmbientLight, Box3, BoxGeometry, CanvasTexture, ConeGeometry, CylinderGeometry, DirectionalLight, Group, Mesh,
  MeshStandardMaterial, OctahedronGeometry, PerspectiveCamera, Scene, SphereGeometry, SRGBColorSpace, TorusGeometry,
  Vector3, WebGLRenderer,
} from 'three'

const mats = new Map()
export function mat(color, extra = {}) {
  const key = color + JSON.stringify(extra)
  let m = mats.get(key)
  if (!m) mats.set(key, (m = new MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, ...extra })))
  return m
}
function add(g, geo, m, x = 0, y = 0, z = 0) {
  const mesh = new Mesh(geo, m)
  mesh.position.set(x, y, z)
  g.add(mesh)
  return mesh
}
const geos = new Map()
const cached = (key, make) => {
  let g = geos.get(key)
  if (!g) geos.set(key, (g = make()))
  return g
}
const B = (w, h, d) => cached(`b${w},${h},${d}`, () => new BoxGeometry(w, h, d))
const C = (rt, rb, h, s = 16) => cached(`c${rt},${rb},${h},${s}`, () => new CylinderGeometry(rt, rb, h, s))
const K = (r, h, s = 4) => cached(`k${r},${h},${s}`, () => new ConeGeometry(r, h, s))
const S = (r, w = 16, h = 12) => cached(`s${r},${w},${h}`, () => new SphereGeometry(r, w, h))
const box = (g, w, h, d, color, x, y, z, extra) => add(g, B(w, h, d), mat(color, extra), x, y, z)

// Shiny glows gold, radiant pink, with little gems around.
function sparkle(g, variant, height) {
  if (!variant) return g
  const color = variant === 1 ? '#ffd83a' : '#ff6ae8'
  const gem = cached('gem', () => new OctahedronGeometry(0.12))
  const m = mat(color, { emissive: color, emissiveIntensity: variant === 1 ? 0.9 : 1.6 })
  for (let i = 0; i < (variant === 1 ? 4 : 7); i++) {
    const a = i * 2.4
    add(g, gem, m, Math.cos(a) * 0.85, 0.25 + ((i * 0.37) % 1) * height, Math.sin(a) * 0.7)
  }
  g.traverse((o) => {
    if (!o.isMesh || o.material === m) return
    const old = o.material
    o.material = mat(`#${old.color.getHexString()}`, { emissive: color, emissiveIntensity: variant === 1 ? 0.18 : 0.38 })
  })
  return g
}

function face(g, y, z, spread = 0.2, size = 0.13) {
  for (const sx of [-1, 1]) {
    box(g, size, size * 1.3, 0.05, '#15151c', sx * spread, y, z)
    box(g, size * 0.4, size * 0.4, 0.02, '#ffffff', sx * spread + 0.025, y + size * 0.35, z + 0.03)
  }
}

function ears(g, type, y, color, accent, w = 0.34) {
  for (const sx of [-1, 1]) {
    if (type === 'round') {
      box(g, 0.28, 0.28, 0.14, color, sx * w, y + 0.1, 0)
      box(g, 0.14, 0.14, 0.04, accent, sx * w, y + 0.1, 0.08)
    } else if (type === 'pointy') {
      const e = add(g, K(0.18, 0.42), mat(color), sx * w, y + 0.18, 0)
      e.rotation.z = -sx * 0.18
      add(g, K(0.08, 0.2), mat(accent), sx * w, y + 0.14, 0.08).rotation.z = -sx * 0.18
    } else if (type === 'long') {
      box(g, 0.2, 0.62, 0.14, color, sx * w * 0.65, y + 0.3, 0).rotation.z = -sx * 0.12
      box(g, 0.09, 0.42, 0.04, accent, sx * w * 0.65, y + 0.3, 0.08).rotation.z = -sx * 0.12
    } else if (type === 'horn') {
      add(g, K(0.11, 0.44, 6), mat(accent), sx * w, y + 0.18, 0).rotation.z = -sx * 0.4
    }
  }
}

export function buildPet(def, variant = 0) {
  const g = new Group()
  const { form, body, accent } = def
  if (form === 'beast') {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.22, 0.28, 0.22, body, sx * 0.24, 0.14, sz * 0.24 - 0.12)
    box(g, 0.74, 0.5, 0.8, body, 0, 0.53, -0.12)
    box(g, 0.86, 0.72, 0.68, body, 0, 1.0, 0.2)
    box(g, 0.44, 0.24, 0.1, accent, 0, 0.82, 0.57)
    box(g, 0.12, 0.08, 0.04, '#15151c', 0, 0.9, 0.63)
    face(g, 1.1, 0.55)
    ears(g, def.ears, 1.36, body, accent)
    box(g, 0.2, 0.2, 0.42, accent, 0, 0.72, -0.66).rotation.x = 0.6
  } else if (form === 'bird') {
    box(g, 0.82, 0.78, 0.7, body, 0, 0.62, 0)
    box(g, 0.5, 0.42, 0.04, accent, 0, 0.5, 0.37)
    for (const sx of [-1, 1]) {
      box(g, 0.14, 0.52, 0.56, body, sx * 0.52, 0.66, -0.06).rotation.z = sx * 0.4
      box(g, 0.1, 0.24, 0.4, accent, sx * 0.66, 0.46, -0.1).rotation.z = sx * 0.55
      box(g, 0.2, 0.14, 0.3, '#ff9a2a', sx * 0.2, 0.07, 0.1)
    }
    box(g, 0.74, 0.62, 0.62, body, 0, 1.26, 0.06)
    add(g, K(0.17, 0.3), mat('#ff9a2a'), 0, 1.16, 0.5).rotation.x = Math.PI / 2
    face(g, 1.36, 0.38, 0.19)
    ears(g, def.ears, 1.55, body, accent, 0.24)
  } else if (form === 'fish') {
    box(g, 0.66, 0.8, 0.92, body, 0, 0.8, 0)
    box(g, 0.68, 0.24, 0.8, accent, 0, 0.55, 0.02)
    add(g, K(0.36, 0.5), mat(accent), 0, 0.8, -0.7).rotation.x = Math.PI / 2
    add(g, K(0.2, 0.4), mat(accent), 0, 1.34, -0.1)
    for (const sx of [-1, 1]) box(g, 0.34, 0.08, 0.3, accent, sx * 0.46, 0.62, 0.05).rotation.z = -sx * 0.5
    face(g, 0.95, 0.47, 0.18, 0.15)
    box(g, 0.22, 0.07, 0.03, '#7a2a30', 0, 0.68, 0.47)
    ears(g, def.ears, 1.14, body, accent, 0.2)
    box(g, 0.3, 0.2, 0.3, '#cfefff', 0, 0.1, 0, { transparent: true, opacity: 0.6 })
  } else {
    box(g, 1.04, 0.86, 0.9, body, 0, 0.5, 0)
    box(g, 0.8, 0.22, 0.7, body, 0, 1.0, 0)
    box(g, 0.6, 0.2, 0.04, accent, 0, 0.28, 0.46)
    face(g, 0.66, 0.47, 0.23, 0.16)
    box(g, 0.2, 0.06, 0.03, '#15151c', 0, 0.46, 0.47)
    ears(g, def.ears, 1.1, body, accent, 0.34)
    for (const sx of [-1, 1]) box(g, 0.26, 0.2, 0.3, accent, sx * 0.62, 0.3, 0.1)
  }
  return sparkle(g, variant, 1.4)
}

function hat(g, type, color) {
  const y = 2.2
  if (type === 'bandana') {
    box(g, 0.68, 0.2, 0.68, color, 0, y + 0.02, 0)
    box(g, 0.18, 0.3, 0.12, color, 0.3, y - 0.14, -0.36).rotation.z = 0.4
  } else if (type === 'cap') {
    box(g, 0.68, 0.24, 0.68, color, 0, y + 0.1, 0)
    box(g, 0.54, 0.07, 0.34, color, 0, y + 0.01, 0.46)
  } else if (type === 'straw') {
    add(g, C(0.66, 0.66, 0.08, 18), mat(color), 0, y + 0.03, 0)
    add(g, C(0.3, 0.36, 0.3, 14), mat(color), 0, y + 0.2, 0)
  } else if (type === 'tricorn') {
    box(g, 1.1, 0.14, 0.8, color, 0, y + 0.04, 0)
    box(g, 0.62, 0.34, 0.56, color, 0, y + 0.24, 0)
    box(g, 0.18, 0.18, 0.04, '#ffd23a', 0, y + 0.24, 0.3)
  } else if (type === 'helmet') {
    add(g, S(0.48, 18, 14), mat(color, { metalness: 0.5, roughness: 0.35 }), 0, y - 0.05, -0.1).scale.set(1, 0.85, 1)
    add(g, cached('rim', () => new TorusGeometry(0.2, 0.06, 8, 18)), mat('#ffd23a', { metalness: 0.7 }), 0, y + 0.18, 0.32)
  } else if (type === 'hood') {
    box(g, 0.74, 0.28, 0.74, color, 0, y + 0.06, -0.02)
    box(g, 0.74, 0.6, 0.18, color, 0, y - 0.28, -0.36)
    for (const sx of [-1, 1]) box(g, 0.12, 0.6, 0.62, color, sx * 0.34, y - 0.28, -0.04)
  } else if (type === 'crown') {
    const gold = mat(color, { metalness: 0.8, roughness: 0.25, emissive: color, emissiveIntensity: 0.25 })
    add(g, C(0.36, 0.34, 0.24, 12), gold, 0, y + 0.12, 0)
    for (let i = 0; i < 5; i++) add(g, K(0.09, 0.26), gold, Math.sin((i / 5) * 6.283) * 0.32, y + 0.36, Math.cos((i / 5) * 6.283) * 0.32)
  }
}

export function buildCrew(def, variant = 0) {
  const g = new Group()
  const skin = '#ffcf9e'
  for (const sx of [-1, 1]) {
    box(g, 0.32, 0.72, 0.34, '#2c3446', sx * 0.18, 0.36, 0)
    box(g, 0.34, 0.14, 0.42, '#4a3020', sx * 0.18, 0.07, 0.04)
    box(g, 0.24, 0.72, 0.28, def.shirt, sx * 0.52, 1.16, 0.02).rotation.x = -0.35
    box(g, 0.22, 0.2, 0.24, skin, sx * 0.52, 0.76, 0.18)
  }
  box(g, 0.78, 0.82, 0.44, def.shirt, 0, 1.13, 0)
  box(g, 0.8, 0.12, 0.46, '#3a2a20', 0, 0.78, 0)
  box(g, 0.62, 0.6, 0.6, skin, 0, 1.86, 0)
  face(g, 1.92, 0.31, 0.13, 0.09)
  box(g, 0.22, 0.05, 0.03, '#7a3b2a', 0, 1.7, 0.31)
  hat(g, def.hat, def.hatColor)
  // A fishing rod in the right hand.
  const rod = box(g, 0.06, 1.9, 0.06, '#5b3a22', 0.64, 1.35, 0.5)
  rod.rotation.x = 0.55
  box(g, 0.02, 0.9, 0.02, '#e8eef4', 0.64, 1.7, 1.0)
  return sparkle(g, variant, 2.4)
}

// --- Eggs ------------------------------------------------------------------------------------
const eggTextures = new Map()
function eggTexture(look) {
  const key = look.shell + look.stripe
  let t = eggTextures.get(key)
  if (t) return t
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const x = c.getContext('2d')
  x.fillStyle = look.shell
  x.fillRect(0, 0, 512, 256)
  x.fillStyle = look.stripe
  // A zigzag band, a white cap and dots.
  x.beginPath()
  x.moveTo(0, 0)
  x.lineTo(0, 70)
  for (let i = 0; i <= 16; i++) x.lineTo(i * 32, i % 2 ? 100 : 66)
  x.lineTo(512, 0)
  x.fill()
  x.fillRect(0, 168, 512, 18)
  for (let i = 0; i < 14; i++) {
    x.beginPath()
    x.arc((i * 137) % 512, 125 + ((i * 53) % 90), 6 + (i % 3) * 3, 0, 6.283)
    x.fill()
  }
  t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  eggTextures.set(key, t)
  return t
}
const eggMats = new Map()
export function buildEgg(look) {
  const g = new Group()
  const key = look.shell + look.stripe
  let m = eggMats.get(key)
  if (!m) eggMats.set(key, (m = new MeshStandardMaterial({ map: eggTexture(look), roughness: 0.35 })))
  const e = add(g, S(1, 32, 24), m, 0, 1.25, 0)
  // Narrower at the top, like an egg.
  e.geometry = cached('eggGeo', () => {
    const geo = new SphereGeometry(1, 32, 24)
    const p = geo.attributes.position
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i)
      const k = 1 - Math.max(0, y) * 0.2
      p.setXYZ(i, p.getX(i) * k, y * 1.28, p.getZ(i) * k)
    }
    geo.computeVertexNormals()
    return geo
  })
  return g
}

// --- Chests ----------------------------------------------------------------------------------
function emblem(g, type, y, z) {
  const gold = '#ffe066'
  if (type === 'skull') {
    box(g, 0.6, 0.46, 0.1, '#f4f1e6', 0, y + 0.06, z)
    box(g, 0.36, 0.2, 0.1, '#f4f1e6', 0, y - 0.24, z)
    for (const sx of [-1, 1]) {
      box(g, 0.14, 0.16, 0.04, '#15151c', sx * 0.14, y + 0.06, z + 0.06)
      box(g, 1.0, 0.1, 0.06, '#f4f1e6', 0, y - 0.1, z - 0.03).rotation.z = sx * 0.55
    }
  } else if (type === 'anchor') {
    box(g, 0.12, 0.8, 0.08, gold, 0, y, z)
    box(g, 0.5, 0.1, 0.08, gold, 0, y + 0.22, z)
    add(g, cached('arc', () => new TorusGeometry(0.32, 0.06, 8, 18, Math.PI)), mat(gold), 0, y - 0.1, z).rotation.z = Math.PI
  } else if (type === 'magnet') {
    add(g, cached('mag', () => new TorusGeometry(0.3, 0.12, 8, 18, Math.PI)), mat('#e5383b'), 0, y, z)
    for (const sx of [-1, 1]) {
      box(g, 0.24, 0.24, 0.2, '#e5383b', sx * 0.3, y - 0.12, z)
      box(g, 0.25, 0.14, 0.21, '#f4f6fa', sx * 0.3, y - 0.3, z)
    }
  } else if (type === 'porthole') {
    add(g, C(0.34, 0.34, 0.12, 20), mat('#7fd3ff', { emissive: '#2a8fd0', emissiveIntensity: 0.4 }), 0, y, z).rotation.x = Math.PI / 2
    add(g, cached('port', () => new TorusGeometry(0.36, 0.08, 8, 24)), mat('#ffd23a', { metalness: 0.7 }), 0, y, z + 0.05)
  } else {
    add(g, cached('star', () => new OctahedronGeometry(0.4)), mat(gold, { emissive: '#ffb02e', emissiveIntensity: 0.5 }), 0, y, z).scale.z = 0.35
  }
}

// { group, lid }: lid.rotation.x < 0 opens it (hinged at the back).
export function buildChest(look) {
  const group = new Group()
  const W = 3.0
  const D = 1.7
  const gold = '#ffd23a'
  box(group, W, 1.2, D, look.body, 0, 0.65, 0)
  box(group, W + 0.08, 0.2, D + 0.08, look.band, 0, 0.14, 0)
  for (const x of [-1.15, 1.15]) box(group, 0.24, 1.24, D + 0.1, look.band, x, 0.66, 0)
  box(group, W + 0.1, 0.16, D + 0.1, look.band, 0, 1.22, 0)
  const lid = new Group()
  lid.position.set(0, 1.3, -D / 2)
  const dome = cached('dome', () => new CylinderGeometry(D / 2, D / 2, W, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2))
  add(lid, dome, mat(look.body), 0, 0, D / 2).scale.y = 0.78
  const band = cached('domeBand', () => new CylinderGeometry(D / 2 + 0.05, D / 2 + 0.05, 0.24, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2))
  for (const x of [-1.15, 1.15]) add(lid, band, mat(look.band), x, 0, D / 2).scale.y = 0.78
  group.add(lid)
  box(group, 0.46, 0.52, 0.12, gold, 0, 1.18, D / 2 + 0.08, { metalness: 0.6, roughness: 0.3 })
  box(group, 0.12, 0.2, 0.04, '#15151c', 0, 1.14, D / 2 + 0.15)
  emblem(group, look.emblem, 0.55, D / 2 + 0.08)
  return { group, lid }
}

// --- Icons ----------------------------------------------------------------------------------
let kit = null
const icons = new Map()
// A cached square render of build() (an Object3D) as a data URL ('' if WebGL refuses).
export function iconFor(key, build) {
  let url = icons.get(key)
  if (url !== undefined) return url
  url = ''
  try {
    if (!kit) {
      const renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
      renderer.setPixelRatio(1)
      renderer.setSize(160, 160)
      renderer.outputColorSpace = SRGBColorSpace
      const scene = new Scene()
      scene.add(new AmbientLight('#ffffff', 1.5))
      const sun = new DirectionalLight('#ffffff', 2)
      sun.position.set(2, 4, 3)
      scene.add(sun)
      kit = { renderer, scene, camera: new PerspectiveCamera(28, 1, 0.1, 60) }
    }
    const model = build()
    model.rotation.y = -0.42
    kit.scene.add(model)
    const bounds = new Box3().setFromObject(model)
    const c = bounds.getCenter(new Vector3())
    const s = bounds.getSize(new Vector3())
    const d = (Math.max(s.x, s.y, s.z) * 0.56) / Math.tan((14 * Math.PI) / 180)
    kit.camera.position.set(c.x, c.y + d * 0.16, c.z + d)
    kit.camera.lookAt(c)
    kit.renderer.render(kit.scene, kit.camera)
    url = kit.renderer.domElement.toDataURL()
    kit.scene.remove(model)
  } catch (err) {
    console.warn('[creatures] icon failed', key, err)
  }
  icons.set(key, url)
  return url
}
export const unitIcon = (kind, def, variant = 0) => iconFor(`${kind}|${def.id}|${variant}`, () => (kind === 'pet' ? buildPet : buildCrew)(def, variant))
