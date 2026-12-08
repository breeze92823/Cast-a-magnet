// Synthesised sound effects (Web Audio, no files): every sound is built from
// oscillators and filtered noise at the moment it plays. The context starts on
// the first user gesture (browsers refuse audio before one). All calls are safe
// to make before that: they just do nothing.

let ctx = null
let master = null
let noiseBuf = null
let ambience = null // underwater rumble { src, gain }
let volume = 80 // the portal's master_volume, 0..100
let muted = false // an ad break
const level = () => (muted ? 0 : (0.55 * volume) / 80) // 80 (the default) is the mix as authored
export function setVolume(v) {
  volume = v
  if (master) master.gain.value = level()
}
export function setMuted(on) {
  muted = on
  if (master) master.gain.value = level()
}
let charge = null // the rising charge tone { osc, gain, osc2 }

function start() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    return
  }
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return
  ctx = new AC()
  master = ctx.createGain()
  master.gain.value = level()
  const comp = ctx.createDynamicsCompressor()
  comp.threshold.value = -14
  comp.ratio.value = 4
  master.connect(comp).connect(ctx.destination)
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const d = noiseBuf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
}
for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, start, { capture: true, passive: true })

const now = () => ctx.currentTime

function env(gainNode, t, attack, peak, decay, hold = 0) {
  const g = gainNode.gain
  g.cancelScheduledValues(t)
  g.setValueAtTime(0.0001, t)
  g.exponentialRampToValueAtTime(peak, t + attack)
  if (hold) g.setValueAtTime(peak, t + attack + hold)
  g.exponentialRampToValueAtTime(0.0001, t + attack + hold + decay)
}

function tone(freq, { type = 'sine', t = 0, attack = 0.005, peak = 0.3, decay = 0.25, hold = 0, to = null, glide = 0.1, dest = master, detune = 0 } = {}) {
  if (!ctx) return
  const at = now() + t
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, at)
  o.detune.value = detune
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + glide)
  env(g, at, attack, peak, decay, hold)
  o.connect(g).connect(dest)
  o.start(at)
  o.stop(at + attack + hold + decay + 0.05)
}

function noise({ t = 0, attack = 0.005, peak = 0.3, decay = 0.3, hold = 0, type = 'lowpass', freq = 1200, to = null, glide = 0.2, q = 0.8 } = {}) {
  if (!ctx) return
  const at = now() + t
  const src = ctx.createBufferSource()
  src.buffer = noiseBuf
  const f = ctx.createBiquadFilter()
  f.type = type
  f.frequency.setValueAtTime(freq, at)
  if (to) f.frequency.exponentialRampToValueAtTime(to, at + glide)
  f.Q.value = q
  const g = ctx.createGain()
  env(g, at, attack, peak, decay, hold)
  src.connect(f).connect(g).connect(master)
  src.start(at, Math.random() * 1.5)
  src.stop(at + attack + hold + decay + 0.05)
}

// A few inharmonic partials: metal ringing (clank, bell).
function metal(base, { t = 0, peak = 0.12, decay = 0.6 } = {}) {
  for (const [r, a] of [[1, 1], [2.76, 0.6], [5.4, 0.35], [8.93, 0.2]]) tone(base * r, { type: 'sine', t, peak: peak * a, decay: decay / Math.sqrt(r) })
}

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12) // midi -> Hz

export const sfx = {
  click() {
    tone(900, { type: 'triangle', peak: 0.15, decay: 0.06, to: 1300, glide: 0.04 })
  },
  pop() {
    tone(500, { type: 'sine', peak: 0.25, decay: 0.12, to: 1100, glide: 0.08 })
  },
  // Charge: one held tone that follows the meter (0..1).
  chargeStart() {
    if (!ctx) return
    sfx.chargeStop()
    const osc = ctx.createOscillator()
    const osc2 = ctx.createOscillator()
    const gain = ctx.createGain()
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 1800
    osc.type = 'sawtooth'
    osc2.type = 'square'
    osc.frequency.value = 220
    osc2.frequency.value = 221.5
    gain.gain.value = 0.0001
    gain.gain.exponentialRampToValueAtTime(0.06, now() + 0.08)
    osc.connect(f)
    osc2.connect(f)
    f.connect(gain).connect(master)
    osc.start()
    osc2.start()
    charge = { osc, osc2, gain }
  },
  chargeLevel(v) {
    if (!charge) return
    const f = 180 + v * 520
    charge.osc.frequency.setTargetAtTime(f, now(), 0.02)
    charge.osc2.frequency.setTargetAtTime(f * 1.007, now(), 0.02)
  },
  chargeStop() {
    if (!charge) return
    const { osc, osc2, gain } = charge
    gain.gain.setTargetAtTime(0.0001, now(), 0.03)
    osc.stop(now() + 0.15)
    osc2.stop(now() + 0.15)
    charge = null
  },
  // Release: a whoosh and the rope hissing out.
  cast(power) {
    noise({ type: 'bandpass', freq: 400, to: 2600, glide: 0.35, peak: 0.35 + power * 0.15, attack: 0.02, decay: 0.4, q: 1.2 })
    tone(300, { type: 'triangle', peak: 0.12, to: 900, glide: 0.3, decay: 0.3 })
    noise({ t: 0.1, type: 'highpass', freq: 3000, peak: 0.06, attack: 0.05, hold: 0.45, decay: 0.2 })
  },
  splash(big = 1) {
    noise({ type: 'lowpass', freq: 3000, to: 300, glide: 0.5, peak: 0.5 * big, attack: 0.005, decay: 0.6 })
    noise({ type: 'bandpass', freq: 900, peak: 0.25 * big, attack: 0.01, decay: 0.25, q: 2 })
    tone(180, { type: 'sine', peak: 0.35 * big, to: 60, glide: 0.25, decay: 0.3 })
    for (let i = 0; i < 6; i++) sfx.bubble(0.15 + Math.random() * 0.5, 0.5)
  },
  bubble(t = 0, vol = 1) {
    const f = 400 + Math.random() * 700
    tone(f, { t, type: 'sine', peak: 0.07 * vol, to: f * 2.2, glide: 0.06, decay: 0.07 })
  },
  diveStart() {
    if (!ctx || ambience) return
    const src = ctx.createBufferSource()
    src.buffer = noiseBuf
    src.loop = true
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 260
    const gain = ctx.createGain()
    gain.gain.value = 0.0001
    gain.gain.exponentialRampToValueAtTime(0.22, now() + 0.5)
    const hum = ctx.createOscillator()
    hum.frequency.value = 55
    const hg = ctx.createGain()
    hg.gain.value = 0.05
    hum.connect(hg).connect(gain)
    src.connect(f).connect(gain).connect(master)
    src.start()
    hum.start()
    ambience = { src, hum, gain }
  },
  diveStop() {
    if (!ambience) return
    const { src, hum, gain } = ambience
    gain.gain.setTargetAtTime(0.0001, now(), 0.15)
    src.stop(now() + 0.8)
    hum.stop(now() + 0.8)
    ambience = null
  },
  // Through a green gate: a bright ding that climbs with the streak.
  gateGood(streak = 0) {
    const n = 76 + Math.min(streak, 8) * 2
    tone(NOTE(n), { type: 'triangle', peak: 0.25, decay: 0.35 })
    tone(NOTE(n + 7), { type: 'sine', t: 0.06, peak: 0.2, decay: 0.4 })
    tone(NOTE(n + 12), { type: 'sine', t: 0.12, peak: 0.16, decay: 0.5 })
    noise({ type: 'highpass', freq: 6000, peak: 0.08, decay: 0.2 })
  },
  gateBad() {
    tone(220, { type: 'sawtooth', peak: 0.14, to: 110, glide: 0.3, decay: 0.35 })
    tone(233, { type: 'square', peak: 0.08, to: 104, glide: 0.3, decay: 0.3 })
    noise({ type: 'lowpass', freq: 600, peak: 0.15, decay: 0.2 })
  },
  // The magnet slams into the seabed and grabs something.
  hook() {
    tone(120, { type: 'sine', peak: 0.6, to: 40, glide: 0.3, decay: 0.45 })
    noise({ type: 'lowpass', freq: 900, to: 150, glide: 0.4, peak: 0.4, decay: 0.5 })
    metal(520, { t: 0.02, peak: 0.12, decay: 0.9 })
  },
  hookedSting() {
    for (const [i, n] of [72, 76, 79, 84].entries()) tone(NOTE(n), { type: 'square', t: i * 0.06, peak: 0.07, decay: 0.18 })
  },
  // One reel tap: a ratchet click pitched by how close the treasure is (0 = landed).
  reelTap(p) {
    const f = 700 + (1 - p) * 900
    tone(f, { type: 'square', peak: 0.08, decay: 0.035 })
    noise({ type: 'bandpass', freq: 2500, peak: 0.1, decay: 0.04, q: 3 })
    if (Math.random() < 0.3) sfx.bubble(0.02, 0.6)
  },
  reelStrain() {
    tone(90 + Math.random() * 30, { type: 'sawtooth', peak: 0.05, to: 70, glide: 0.2, decay: 0.25 })
  },
  // The catch: a fanfare that grows with rarity (tier 0..5).
  win(tier = 0) {
    const chords = [[72, 76, 79], [74, 78, 81], [76, 79, 83], [77, 81, 84], [79, 83, 86], [81, 84, 88]]
    const steps = 2 + Math.min(tier, 4)
    for (let s = 0; s < steps; s++) {
      const base = chords[Math.min(s, chords.length - 1)]
      for (const n of base) tone(NOTE(n + (s === steps - 1 ? 5 : 0)), { type: 'triangle', t: s * 0.1, peak: 0.1, decay: s === steps - 1 ? 0.9 : 0.2 })
    }
    noise({ t: (steps - 1) * 0.1, type: 'highpass', freq: 5000, peak: 0.12, decay: 0.6 })
    tone(NOTE(48), { type: 'sine', peak: 0.3, decay: 0.6 })
    if (tier >= 3) for (let i = 0; i < 10; i++) tone(NOTE(96 + ((i * 5) % 12)), { type: 'sine', t: 0.4 + i * 0.05, peak: 0.05, decay: 0.3 })
  },
  sparkle() {
    for (let i = 0; i < 5; i++) tone(NOTE(90 + Math.floor(Math.random() * 10)), { type: 'sine', t: i * 0.04, peak: 0.05, decay: 0.2 })
  },
  lose() {
    for (const [i, n] of [67, 63, 60, 55].entries()) tone(NOTE(n), { type: 'triangle', t: i * 0.16, peak: 0.16, decay: 0.3 })
    noise({ type: 'lowpass', freq: 2000, to: 200, glide: 0.6, peak: 0.25, decay: 0.7 })
  },
  coins(n = 6) {
    for (let i = 0; i < n; i++) {
      const f = 1800 + Math.random() * 800
      tone(f, { type: 'square', t: i * 0.055, peak: 0.05, decay: 0.08 })
      tone(f * 1.5, { type: 'sine', t: i * 0.055 + 0.03, peak: 0.06, decay: 0.15 })
    }
  },
  whoosh() {
    noise({ type: 'bandpass', freq: 2500, to: 500, glide: 0.25, peak: 0.2, attack: 0.03, decay: 0.25, q: 1.5 })
  },
  error() {
    tone(200, { type: 'square', peak: 0.1, decay: 0.12 })
    tone(150, { type: 'square', t: 0.1, peak: 0.1, decay: 0.15 })
  },
}
