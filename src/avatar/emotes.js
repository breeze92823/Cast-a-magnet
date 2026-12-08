// Boxity emotes (the picker is Boxity's): the catalogue's clips played straight on the standard
// rig. A clip is { len, loop, tracks: { bone: [[s, xDeg, yDeg, zDeg], ...] } }, deltas over the
// bind pose, euler XYZ right-multiplied, smoothstep between keys.
import { Euler, Quaternion } from 'three'
import { environment } from '../bloxity.js'

const DEG = Math.PI / 180
let catalogue = null // promise of Map(id -> clip)

function clips() {
  catalogue ||= fetch(`${environment().apiUrl}/v1/avatar/emotes`)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return r.json()
    })
    .then((body) => new Map((body.emotes || []).map((e) => [String(e.id), e.clip])))
    .catch(() => {
      catalogue = null // try again on the next pick
      return new Map()
    })
  return catalogue
}

function sample(keys, t) {
  if (t <= keys[0][0]) return keys[0]
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i]
    const b = keys[i + 1]
    if (t > b[0]) continue
    let s = (t - a[0]) / (b[0] - a[0] || 1)
    s = s * s * (3 - 2 * s)
    return [t, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s, a[3] + (b[3] - a[3]) * s]
  }
  return keys[keys.length - 1]
}

export function createEmotePlayer() {
  let bones = new Map() // name -> { bone, bind }
  let current = '' // the emote id asked for
  let clip = null
  let time = 0
  const q = new Quaternion()
  const euler = new Euler(0, 0, 0, 'XYZ')

  function rest() {
    if (!clip) return
    for (const name in clip.tracks) {
      const b = bones.get(name)
      if (b) b.bone.quaternion.copy(b.bind)
    }
    clip = null
  }

  return {
    // Call with every new avatar while it is still in its bind pose.
    setAvatar(root) {
      bones = new Map()
      for (const [name, node] of Object.entries(root.nodes || {})) bones.set(name, { bone: node, bind: node.quaternion.clone() })
    },
    get id() {
      return current
    },
    // `elapsed` s already played (a remote player's emote that started earlier).
    async play(id, elapsed = 0) {
      rest()
      current = id
      time = elapsed
      const from = performance.now()
      const next = (await clips()).get(id)
      if (current !== id) return
      if (!next?.tracks || !(next.len > 0)) current = '' // unknown id: ignored quietly
      else {
        clip = next
        time += (performance.now() - from) / 1000
      }
    },
    stop() {
      rest()
      current = ''
    },
    // After the animator, so the emote wins on the bones it moves.
    update(dt) {
      if (!clip) return
      time += dt
      if (!clip.loop && time > clip.len) return this.stop()
      const t = clip.loop ? time % clip.len : time
      for (const name in clip.tracks) {
        const b = bones.get(name)
        const keys = clip.tracks[name]
        if (!b || !keys?.length) continue
        const v = sample(keys, t)
        b.bone.quaternion.copy(b.bind).multiply(q.setFromEuler(euler.set(v[1] * DEG, v[2] * DEG, v[3] * DEG, 'XYZ')))
      }
    },
  }
}
