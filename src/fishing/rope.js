import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial, Vector3 } from 'three'

// A rope between two points: a thin tube along a sagging curve, rebuilt in
// place each frame (no allocation). `sag` drops the middle (m), `wobble` adds a
// travelling sideways wave (taut line vibrating while reeling).
const SEG = 28
const RAD = 6

export class Rope {
  constructor(scene, { radius = 0.035, color = '#3b3026' } = {}) {
    this.radius = radius
    const verts = (SEG + 1) * RAD
    this.positions = new Float32Array(verts * 3)
    this.normals = new Float32Array(verts * 3)
    const index = []
    for (let s = 0; s < SEG; s++) {
      for (let r = 0; r < RAD; r++) {
        const a = s * RAD + r
        const b = s * RAD + ((r + 1) % RAD)
        const c = (s + 1) * RAD + r
        const d = (s + 1) * RAD + ((r + 1) % RAD)
        index.push(a, c, b, b, c, d)
      }
    }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(this.positions, 3))
    geo.setAttribute('normal', new BufferAttribute(this.normals, 3))
    geo.setIndex(index)
    this.mesh = new Mesh(geo, new MeshStandardMaterial({ color, roughness: 0.9 }))
    this.mesh.frustumCulled = false
    this.mesh.castShadow = true
    this.mesh.visible = false
    scene.add(this.mesh)
    this._p = Array.from({ length: SEG + 1 }, () => new Vector3())
    this._t = new Vector3()
    this._n = new Vector3()
    this._b = new Vector3()
    this._up = new Vector3(0, 1, 0)
    this._side = new Vector3(1, 0, 0)
  }

  set visible(v) {
    this.mesh.visible = v
  }
  get visible() {
    return this.mesh.visible
  }

  update(a, b, sag = 0, wobble = 0, time = 0) {
    const p = this._p
    const dx = b.x - a.x
    const dy = b.y - a.y
    const dz = b.z - a.z
    const len = Math.hypot(dx, dy, dz) || 1
    // Sideways for the wobble: horizontal, across the line.
    this._side.set(-dz, 0, dx)
    if (this._side.lengthSq() < 1e-6) this._side.set(1, 0, 0)
    this._side.normalize()
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG
      const bell = 4 * t * (1 - t)
      const w = wobble * Math.sin(t * Math.PI * 3 - time * 40) * bell
      p[i].set(a.x + dx * t + this._side.x * w, a.y + dy * t - sag * bell, a.z + dz * t + this._side.z * w)
    }
    const pos = this.positions
    const nor = this.normals
    for (let i = 0; i <= SEG; i++) {
      const prev = p[Math.max(0, i - 1)]
      const next = p[Math.min(SEG, i + 1)]
      this._t.subVectors(next, prev).normalize()
      this._n.crossVectors(this._t, Math.abs(this._t.y) > 0.9 ? this._side : this._up).normalize()
      this._b.crossVectors(this._t, this._n)
      for (let r = 0; r < RAD; r++) {
        const ang = (r / RAD) * Math.PI * 2
        const c = Math.cos(ang)
        const s = Math.sin(ang)
        const nx = this._n.x * c + this._b.x * s
        const ny = this._n.y * c + this._b.y * s
        const nz = this._n.z * c + this._b.z * s
        const k = (i * RAD + r) * 3
        pos[k] = p[i].x + nx * this.radius
        pos[k + 1] = p[i].y + ny * this.radius
        pos[k + 2] = p[i].z + nz * this.radius
        nor[k] = nx
        nor[k + 1] = ny
        nor[k + 2] = nz
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true
    this.mesh.geometry.attributes.normal.needsUpdate = true
    this.mesh.geometry.computeBoundingSphere()
    return len
  }
}
