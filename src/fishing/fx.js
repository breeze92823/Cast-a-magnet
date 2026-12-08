import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  NormalBlending,
  Points,
  ShaderMaterial,
} from 'three'
import { paintSoftDot, paintSparkle } from '../textures.js'

// Particles: one pooled Points cloud per blend mode, each particle with its own
// colour, size over life, alpha over life, gravity and drag. Spawning reuses
// the oldest slot, so nothing is allocated per frame. Plus a snowfall cloud
// that is animated entirely in the vertex shader (wraps round the camera).

const VERT = /* glsl */ `
  attribute float size;
  attribute vec4 tint;
  varying vec4 vTint;
  uniform float uScale;
  void main() {
    vTint = tint;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * uScale / max(0.1, -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`
const FRAG = /* glsl */ `
  uniform sampler2D map;
  varying vec4 vTint;
  void main() {
    vec4 t = texture2D(map, gl_PointCoord);
    gl_FragColor = vec4(vTint.rgb * t.rgb, vTint.a * t.a);
    if (gl_FragColor.a < 0.01) discard;
  }
`

const scaleUniforms = []
// Called on resize: pixels per metre at distance 1.
export function setParticleScale(heightPx, fovDeg) {
  const s = heightPx / (2 * Math.tan((fovDeg * Math.PI) / 360))
  for (const u of scaleUniforms) u.value = s
}

const tex = (canvas) => {
  const t = new CanvasTexture(canvas)
  return t
}

export class Particles {
  constructor(scene, max, { additive = true, sparkle = false } = {}) {
    this.max = max
    this.next = 0
    this.pos = new Float32Array(max * 3)
    this.vel = new Float32Array(max * 3)
    this.tint = new Float32Array(max * 4)
    this.size = new Float32Array(max)
    this.life = new Float32Array(max) // remaining
    this.span = new Float32Array(max) // total
    this.s0 = new Float32Array(max)
    this.s1 = new Float32Array(max)
    this.a0 = new Float32Array(max)
    this.grav = new Float32Array(max)
    this.drag = new Float32Array(max)
    this.col = new Float32Array(max * 3)
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(this.pos, 3))
    geo.setAttribute('tint', new BufferAttribute(this.tint, 4))
    geo.setAttribute('size', new BufferAttribute(this.size, 1))
    const uScale = { value: 800 }
    scaleUniforms.push(uScale)
    this.material = new ShaderMaterial({
      uniforms: { map: { value: tex(sparkle ? paintSparkle(64) : paintSoftDot(64)) }, uScale },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: additive ? AdditiveBlending : NormalBlending,
    })
    this.points = new Points(geo, this.material)
    this.points.frustumCulled = false
    this.points.renderOrder = 5
    this.alive = 0
    scene.add(this.points)
    this._c = new Color()
  }

  // o: { x, y, z, vx, vy, vz, life, size, size1, color, alpha, gravity, drag }
  emit(o) {
    const i = this.next
    this.next = (this.next + 1) % this.max
    const i3 = i * 3
    this.pos[i3] = o.x
    this.pos[i3 + 1] = o.y
    this.pos[i3 + 2] = o.z
    this.vel[i3] = o.vx ?? 0
    this.vel[i3 + 1] = o.vy ?? 0
    this.vel[i3 + 2] = o.vz ?? 0
    this.life[i] = this.span[i] = o.life ?? 1
    this.s0[i] = o.size ?? 0.3
    this.s1[i] = o.size1 ?? this.s0[i] * 0.2
    this.a0[i] = o.alpha ?? 1
    this.grav[i] = o.gravity ?? 0
    this.drag[i] = o.drag ?? 0
    this._c.set(o.color ?? '#ffffff')
    this.col[i3] = this._c.r * (o.bright ?? 1)
    this.col[i3 + 1] = this._c.g * (o.bright ?? 1)
    this.col[i3 + 2] = this._c.b * (o.bright ?? 1)
    this.alive = this.max
  }

  // Many at once from a point, spread in a cone/sphere. o as emit, plus count, speed, spread (0..1 of a sphere), up.
  burst(o) {
    const n = o.count ?? 20
    for (let k = 0; k < n; k++) {
      const u = Math.random() * Math.PI * 2
      const v = Math.acos(1 - Math.random() * 2 * (o.spread ?? 1))
      const sp = (o.speed ?? 4) * (0.4 + Math.random() * 0.6)
      const sx = Math.sin(v) * Math.cos(u)
      const sy = Math.cos(v)
      const sz = Math.sin(v) * Math.sin(u)
      this.emit({
        ...o,
        x: o.x + (Math.random() - 0.5) * (o.jitter ?? 0),
        y: o.y + (Math.random() - 0.5) * (o.jitter ?? 0) * 0.3,
        z: o.z + (Math.random() - 0.5) * (o.jitter ?? 0),
        vx: sx * sp + (o.vx ?? 0),
        vy: sy * sp * (o.up ?? 1) + (o.vy ?? 0),
        vz: sz * sp + (o.vz ?? 0),
        life: (o.life ?? 1) * (0.6 + Math.random() * 0.6),
        size: (o.size ?? 0.3) * (0.6 + Math.random() * 0.8),
        color: Array.isArray(o.color) ? o.color[k % o.color.length] : o.color,
      })
    }
  }

  update(dt) {
    if (!this.alive) return
    let any = false
    for (let i = 0; i < this.max; i++) {
      const i3 = i * 3
      const i4 = i * 4
      if (this.life[i] <= 0) {
        if (this.size[i] !== 0) {
          this.size[i] = 0
          this.tint[i4 + 3] = 0
        }
        continue
      }
      any = true
      this.life[i] -= dt
      const k = Math.max(0, this.life[i] / this.span[i]) // 1 -> 0
      const d = Math.exp(-this.drag[i] * dt)
      this.vel[i3] *= d
      this.vel[i3 + 1] = this.vel[i3 + 1] * d - this.grav[i] * dt
      this.vel[i3 + 2] *= d
      this.pos[i3] += this.vel[i3] * dt
      this.pos[i3 + 1] += this.vel[i3 + 1] * dt
      this.pos[i3 + 2] += this.vel[i3 + 2] * dt
      this.size[i] = this.s1[i] + (this.s0[i] - this.s1[i]) * k
      const fadeIn = Math.min(1, (1 - k) * 12)
      this.tint[i4] = this.col[i3]
      this.tint[i4 + 1] = this.col[i3 + 1]
      this.tint[i4 + 2] = this.col[i3 + 2]
      this.tint[i4 + 3] = this.a0[i] * Math.min(fadeIn, k * 2.5)
    }
    const g = this.points.geometry
    g.attributes.position.needsUpdate = true
    g.attributes.size.needsUpdate = true
    g.attributes.tint.needsUpdate = true
    if (!any) this.alive = 0
  }
}

// --- Snowfall ------------------------------------------------------------------------
const SNOW_VERT = /* glsl */ `
  attribute vec3 speed; // x drift, y fall, z wobble phase
  uniform float uTime;
  uniform vec3 uCenter;
  uniform float uScale;
  uniform vec3 uBox;
  uniform vec2 uWind;
  varying float vA;
  void main() {
    vec3 p = position;
    p.y -= speed.y * uTime;
    p.x += (uWind.x + speed.x) * uTime + sin(uTime * 1.3 + speed.z) * 0.6;
    p.z += uWind.y * uTime + cos(uTime * 1.1 + speed.z) * 0.6;
    p = mod(p - uCenter + uBox * 0.5, uBox) - uBox * 0.5 + uCenter;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float d = -mv.z;
    gl_PointSize = (0.09 + fract(speed.z) * 0.12) * uScale / max(0.5, d);
    vA = smoothstep(0.5, 3.0, d) * (1.0 - smoothstep(uBox.x * 0.35, uBox.x * 0.5, d));
    gl_Position = projectionMatrix * mv;
  }
`
const SNOW_FRAG = /* glsl */ `
  uniform sampler2D map;
  uniform float uOpacity;
  varying float vA;
  void main() {
    vec4 t = texture2D(map, gl_PointCoord);
    gl_FragColor = vec4(vec3(1.0), t.a * vA * uOpacity);
    if (gl_FragColor.a < 0.01) discard;
  }
`

export function createSnow(scene, count) {
  const box = [70, 40, 70]
  const pos = new Float32Array(count * 3)
  const speed = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    pos[i * 3] = Math.random() * box[0]
    pos[i * 3 + 1] = Math.random() * box[1]
    pos[i * 3 + 2] = Math.random() * box[2]
    speed[i * 3] = (Math.random() - 0.5) * 1.5
    speed[i * 3 + 1] = 2 + Math.random() * 3
    speed[i * 3 + 2] = Math.random() * 100
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(pos, 3))
  geo.setAttribute('speed', new BufferAttribute(speed, 3))
  const uScale = { value: 800 }
  scaleUniforms.push(uScale)
  const uniforms = {
    uTime: { value: 0 },
    uCenter: { value: { x: 0, y: 0, z: 0 } },
    uScale,
    uBox: { value: { x: box[0], y: box[1], z: box[2] } },
    uWind: { value: { x: 3, y: 1.5 } },
    uOpacity: { value: 0.9 },
    map: { value: tex(paintSoftDot(32)) },
  }
  const mat = new ShaderMaterial({ uniforms, vertexShader: SNOW_VERT, fragmentShader: SNOW_FRAG, transparent: true, depthWrite: false })
  const points = new Points(geo, mat)
  points.frustumCulled = false
  points.renderOrder = 4
  scene.add(points)
  let storm = 1
  return {
    points,
    // intensity 0..1 (calm flurries .. snowstorm)
    update(dt, cam, intensity) {
      storm += (intensity - storm) * (1 - Math.exp(-dt * 0.8))
      uniforms.uTime.value += dt * (0.7 + storm * 0.6)
      const c = uniforms.uCenter.value
      c.x = cam.x
      c.y = cam.y
      c.z = cam.z
      uniforms.uWind.value.x = 1 + storm * 6
      uniforms.uWind.value.y = 0.5 + storm * 3
      uniforms.uOpacity.value = 0.45 + storm * 0.5
      geo.setDrawRange(0, Math.floor(count * (0.35 + 0.65 * storm)))
    },
  }
}
