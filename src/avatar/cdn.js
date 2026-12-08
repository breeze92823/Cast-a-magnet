// Bloxity avatar CDN — asset URL builders for the hat/back .obj accessories
// the game attaches to its own character. Mirrors the path convention the
// Legion SDK's own customizer uses, so an item id resolves to the exact asset
// it would load. Pure string-building only — avatar/loader.js is the
// sole consumer. Ported from Clean Leaves for Loot.

import { environment, sdk } from '../bloxity.js'

const cdn = () => `${environment().staticUrl}/avatars`

// The SDK's own "nothing equipped" sentinels — '' / 'undefined' (as literal
// strings) / null for hats/back items — collapsed to one check so callers
// don't need to know which sentinel a given slot uses.
export function isEquipped(id) {
  return id != null && id !== '-1' && id !== -1 && id !== '' && id !== 'undefined' && id !== 'null'
}

// Equipped-slot table, same shape as SDK.avatar.getEquipped(). `part` slots
// swap the geometry of the matching default_* SkinnedMesh in the base rig;
// `item` slots are .obj meshes at a fixed offset on a bone (hats, hair, masks, back).
// The rest-pose accessories (neck, chest, waist, hand, shoes, held) are in accessorySlots().
export const AVATAR_SLOTS = [
  { key: 'headId', kind: 'part', type: 'head', replaces: 'default_head' },
  { key: 'torsoId', kind: 'part', type: 'torso', replaces: 'default_torso' },
  { key: 'armLId', kind: 'part', type: 'arms', side: 'L', replaces: 'default_arm_L' },
  { key: 'armRId', kind: 'part', type: 'arms', side: 'R', replaces: 'default_arm_R' },
  { key: 'legLId', kind: 'part', type: 'legs', side: 'L', replaces: 'default_leg_L' },
  { key: 'legRId', kind: 'part', type: 'legs', side: 'R', replaces: 'default_leg_R' },
  { key: 'hatId', kind: 'item', type: 'hats', attach: 'Neck1', at: [0, 0.8, 0] },
  { key: 'hairId', kind: 'item', type: 'hats', attach: 'Neck1', at: [0, 0.8, 0] },
  { key: 'maskId', kind: 'item', type: 'hats', attach: 'Neck1', at: [0, 0.8, 0] },
  { key: 'backId', kind: 'item', type: 'back', attach: 'Spine2', at: [0, 0, 0] },
]

// The docs' table, used when the SDK has no getAccessorySlots(). `origin` is in model space.
const ACCESSORIES = [
  { field: 'neckId', dir: 'neck', bone: 'Spine2', origin: [0, 4.8, 0], inheritScale: true },
  { field: 'chestId', dir: 'chest', bone: 'Spine2', origin: [0, 3.6, 0], inheritScale: true },
  { field: 'waistId', dir: 'waist', bone: 'Spine1', origin: [0, 2.4, 0], inheritScale: true },
  { field: 'handId', dir: 'hand', bone: 'ArmL2_leaf', mirrorBone: 'ArmR2_leaf', origin: [0, 0, 0] },
  { field: 'shoesId', dir: 'shoes', bone: 'LegL2_leaf', mirrorBone: 'LegR2_leaf', origin: [0, 0, 0] },
  { field: 'heldLId', dir: 'held', bone: 'ArmL2_leaf', origin: [0, 0, 0] },
  { field: 'heldRId', dir: 'held', mesh: 'held-r', bone: 'ArmR2_leaf', origin: [0, 0, 0] },
]
// The SDK's registry first, so a slot Boxity adds later shows up without a code change.
export function accessorySlots() {
  try {
    const slots = sdk()?.avatar?.getAccessorySlots?.()
    if (Array.isArray(slots) && slots.length) return slots.filter((s) => !AVATAR_SLOTS.some((a) => a.key === s.field))
  } catch {
    // Fall back to the table.
  }
  return ACCESSORIES
}
export function accessoryUrls(slot, id) {
  try {
    const urls = sdk()?.avatar?.getAccessoryUrls?.(slot.field, id)
    if (urls?.mesh) return urls
  } catch {
    // Build them from the pattern.
  }
  return { mesh: `${cdn()}/items/${slot.mesh || slot.dir}/${id}.obj`, texture: `${cdn()}/textures/${slot.dir}/${id}.png` }
}

export function partUrl(slot, id) {
  const suffix = slot.side ? `_${slot.side}` : ''
  return `${cdn()}/parts/${slot.type}/${id}${suffix}.glb`
}

export function itemUrls(slot, id) {
  return {
    mesh: `${cdn()}/items/${slot.type}/${id}.obj`,
    texture: `${cdn()}/textures/${slot.type}/${id}.png`,
  }
}

export function skinUrl(id) {
  return `${cdn()}/skins/${id}.png`
}

// The skin with the worn face, shirt and pants drawn on, built by hand for
// players whose SDK we can't ask (the docs' pattern). Null when none of the
// four is equipped, so the plain skin path is used.
export function composedSkinUrl(equipped) {
  if (!equipped) return null
  const { skinId, pantsId, shirtId, faceId, makeupId } = equipped
  if (!isEquipped(pantsId) && !isEquipped(shirtId) && !isEquipped(faceId) && !isEquipped(makeupId)) return null
  let name = `s${isEquipped(skinId) ? skinId : 0}`
  if (isEquipped(pantsId)) name += `_pn${pantsId}`
  if (isEquipped(shirtId)) name += `_sh${shirtId}`
  if (isEquipped(faceId)) name += `_fc${faceId}`
  if (isEquipped(makeupId)) name += `_mu${makeupId}`
  return `${environment().apiUrl}/v1/avatar/skin-texture/${name}.png`
}

// --- Catalogue ---------------------------------------------------------
// The portal's own renderer resolves each item through the public catalogue
// (`assetPaths` per item) rather than a URL pattern, so an item stored
// somewhere unexpected still loads. Cached by id; a failed lookup resolves to
// null so callers fall back to the pattern URLs above.
const catalogue = new Map()

export function describeItem(id) {
  if (!isEquipped(id)) return Promise.resolve(null)
  const key = String(id)
  let request = catalogue.get(key)
  if (!request) {
    request = fetch(`${environment().apiUrl}/v1/avatar/items/${encodeURIComponent(key)}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .catch(() => null)
    catalogue.set(key, request)
  }
  return request
}

// `assetPaths` entries are host-relative ('/avatars/...') or absolute.
export function assetUrl(path) {
  if (!path) return null
  return path.startsWith('http') ? path : `${environment().staticUrl}${path}`
}
