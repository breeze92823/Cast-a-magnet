// One character for a Bloxity look { k: outfit key, e: equipped ids, p: proportions }, used for
// the local player and every other one. In order: a custom character (it replaces the body), the
// platform character kit (when Boxity has it on), then the manual CDN path (loader.js).
// Never throws: whatever fails leaves the default character.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { PLAYER_DIMS, RIG_HEIGHT } from '../config.js'
import { sdk } from '../bloxity.js'
import { isEquipped } from './cdn.js'
import { loadBaseCharacter } from './character.js'
import { applyProportions, attachCharacterItems, attachEquippedAccessories, attachRestAccessories, captureRest } from './loader.js'

// Ids go into asset URLs, and another player's look is whatever their client sent.
const ID = /^-?[A-Za-z0-9_]{1,40}$/
export function parseLook(json) {
  try {
    return cleanLook(JSON.parse(json))
  } catch {
    return null
  }
}
export function cleanLook(look) {
  if (!look || typeof look !== 'object') return null
  const e = {}
  for (const [key, id] of Object.entries(look.e ?? {})) if (ID.test(String(id))) e[key] = String(id)
  const k = typeof look.k === 'string' && /^[A-Za-z0-9_.-]{1,600}$/.test(look.k) ? look.k : ''
  return { k, e, p: look.p && typeof look.p === 'object' ? look.p : null }
}

const characters = new Map() // glbUrl -> promise of the loaded file, cloned per player

async function customCharacter(equipped) {
  const api = sdk()?.avatar
  if (!isEquipped(equipped.characterId) || !api?.getCharacterFor) return null
  const info = await api.getCharacterFor(equipped)
  if (!info?.glbUrl) return null
  let file = characters.get(info.glbUrl)
  if (!file) characters.set(info.glbUrl, (file = new GLTFLoader().loadAsync(info.glbUrl)))
  let gltf
  try {
    gltf = await file
  } catch (err) {
    characters.delete(info.glbUrl)
    throw err
  }
  const root = cloneSkeleton(gltf.scene)
  root.name = 'character'
  root.nodes = {}
  root.traverse((o) => {
    if (o.name) root.nodes[o.name] = o
    if (o.isMesh) {
      o.castShadow = true
      o.frustumCulled = false
    }
  })
  root.animations = []
  root.scale.setScalar(PLAYER_DIMS.height / RIG_HEIGHT) // same units as player.glb, no sliders

  const fit = {
    matrix(bone) {
      if (!['Neck1', 'Spine2', 'Spine1'].includes(bone)) return null
      const m = api.characterAccessoryMatrix?.(info, bone)
      return m ? new THREE.Matrix4().fromArray(m) : null
    },
    anchor(bone) {
      const a = info.rig?.anchors?.[bone]
      return Array.isArray(a) ? a : typeof a === 'number' ? [a, a, a] : null
    },
  }
  const rest = captureRest(await loadBaseCharacter()) // from player.glb, not from the character
  await attachCharacterItems(root, equipped, fit)
  await attachRestAccessories(root, rest, equipped, fit)
  return root
}

async function dressWithKit(root, key) {
  const kit = sdk()?.character
  if (!key || !kit?.canDress?.(key)) return null
  // 'game': proportions stay ours (applyProportions), the outfit follows the bones.
  return (await kit.dress({ THREE, GLTFLoader, root, outfitKey: key, proportions: 'game' })) || null
}

// { group, custom, dispose() }. `custom` characters ignore the body sliders.
export async function buildAvatar(look) {
  if (look?.e) {
    try {
      const custom = await customCharacter(look.e)
      if (custom) return { group: custom, custom: true, dispose() {} }
    } catch (err) {
      console.warn('[avatar] custom character failed', err)
    }
  }
  const group = await loadBaseCharacter()
  let handle = null
  if (look) {
    try {
      handle = await dressWithKit(group, look.k)
    } catch (err) {
      console.warn('[avatar] character kit failed', err)
    }
    if (!handle) {
      let skinTextureUrl
      try {
        skinTextureUrl = sdk()?.avatar?.getSkinTextureUrlFor?.(look.e) || undefined
      } catch {
        // loader.js builds the URL itself.
      }
      await attachEquippedAccessories(group, look.e, { skinTextureUrl })
    }
  }
  applyProportions(group, look?.p)
  return {
    group,
    custom: false,
    dispose() {
      try {
        handle?.dispose()
      } catch {
        // The rig is thrown away anyway.
      }
    },
  }
}
